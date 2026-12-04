/**
 * IndexedDB storage (ARCHITECTURE §8): database `sleep-reminder` with the stores `settings`, `sleep_log`
 * and `sleep_candidates`. Every port method is one transaction. Migrations only add; an older app that
 * finds a newer database runs read-only and never deletes it.
 */
import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { DayKey, SettingKey, SettingValues, SleepLogEntry, StoragePort } from '../contracts';
import { createMemoryStorage } from './memory-storage';

export const DB_NAME = 'sleep-reminder';

/** Row of the `settings` store. */
export interface SettingRecord<K extends SettingKey = SettingKey> {
  key: K;
  value: SettingValues[K];
  /** ISO 8601 instant of the last write. */
  updatedAt: string;
}

/** Row of the `sleep_candidates` store: a screen-off mark recorded while the app was open (§7.5). */
export interface SleepCandidate {
  night: DayKey;
  at: number;
}

export interface SleepReminderDB extends DBSchema {
  settings: { key: SettingKey; value: SettingRecord };
  sleep_log: { key: DayKey; value: SleepLogEntry };
  sleep_candidates: { key: number; value: SleepCandidate };
}

export type Database = IDBPDatabase<SleepReminderDB>;
export type UpgradeTransaction = IDBPTransaction<
  SleepReminderDB,
  StoreNames<SleepReminderDB>[],
  'versionchange'
>;
export type Migration = (db: Database, tx: UpgradeTransaction) => void;

/**
 * `MIGRATIONS[v - 1]` upgrades version `v - 1` to `v`; the database version is the list length.
 * Only add stores, fields and indexes; never delete or rename anything that holds user data
 * (AGENTS.md §7). Each new version adds a fixture to the migration test in storage.test.ts.
 */
export const MIGRATIONS: readonly Migration[] = [
  // v1 (ARCHITECTURE §8).
  (db) => {
    db.createObjectStore('settings', { keyPath: 'key' });
    db.createObjectStore('sleep_log', { keyPath: 'night' });
    db.createObjectStore('sleep_candidates', { keyPath: 'at' });
  },
];

export const DB_VERSION = MIGRATIONS.length;

const isDomError = (error: unknown, name: string): boolean =>
  typeof error === 'object' && error !== null && 'name' in error && error.name === name;

/** Opens (creating or upgrading) the database at version `migrations.length`. */
export async function openStorageDb(
  name: string = DB_NAME,
  migrations: readonly Migration[] = MIGRATIONS,
): Promise<Database> {
  const version = migrations.length;
  const db: Database = await openDB<SleepReminderDB>(name, version, {
    upgrade(database, oldVersion, _newVersion, tx) {
      for (let v = oldVersion; v < version; v++) migrations[v]?.(database, tx);
    },
    blocking() {
      // A newer app version waits to upgrade in another tab: let it.
      db.close();
    },
  });
  return db;
}

/** StoragePort over an open database; `now` stamps `updatedAt`. */
export function createIdbStorage(db: Database, now: () => Date): StoragePort {
  return {
    async getSetting<K extends SettingKey>(key: K): Promise<SettingValues[K] | undefined> {
      const record = (await db.get('settings', key)) as SettingRecord<K> | undefined;
      return record?.value;
    },
    async setSetting(key, value) {
      await db.put('settings', { key, value, updatedAt: now().toISOString() });
    },
    async addSleepEntryIfAbsent(entry) {
      try {
        await db.add('sleep_log', { ...entry });
        return true;
      } catch (error) {
        // `add` refuses an existing key, so concurrent backfills can never duplicate a night.
        if (isDomError(error, 'ConstraintError')) return false;
        throw error;
      }
    },
    async listSleepEntries() {
      return (await db.getAll('sleep_log')).reverse();
    },
    async clearSleepEntries() {
      await db.clear('sleep_log');
    },
    async addSleepCandidate(candidate) {
      await db.put('sleep_candidates', { night: candidate.night, at: candidate.at });
    },
    async takeSleepCandidates() {
      const tx = db.transaction('sleep_candidates', 'readwrite');
      const [taken] = await Promise.all([tx.store.getAll(), tx.store.clear(), tx.done]);
      return taken;
    },
    async clearAll() {
      const tx = db.transaction(['settings', 'sleep_log', 'sleep_candidates'], 'readwrite');
      await Promise.all([
        tx.objectStore('settings').clear(),
        tx.objectStore('sleep_log').clear(),
        tx.objectStore('sleep_candidates').clear(),
        tx.done,
      ]);
    },
  };
}

/**
 * Storage for an app that is older than its database (VersionError): reads what it can, keeps every
 * write of this session in memory and never modifies or deletes the database.
 */
export function createReadOnlyStorage(db: Database): StoragePort {
  const overlay = createMemoryStorage();
  const written = new Set<SettingKey>();
  const attempt = async <T>(read: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await read();
    } catch {
      return fallback;
    }
  };
  return {
    async getSetting<K extends SettingKey>(key: K): Promise<SettingValues[K] | undefined> {
      if (written.has(key)) return overlay.getSetting(key);
      return attempt(async () => {
        const record = (await db.get('settings', key)) as SettingRecord<K> | undefined;
        return record?.value;
      }, undefined);
    },
    async setSetting(key, value) {
      written.add(key);
      await overlay.setSetting(key, value);
    },
    addSleepEntryIfAbsent: () => Promise.resolve(false),
    listSleepEntries: () => attempt(async () => (await db.getAll('sleep_log')).reverse(), []),
    clearSleepEntries: () => Promise.resolve(),
    addSleepCandidate: () => Promise.resolve(),
    takeSleepCandidates: () => Promise.resolve([]),
    async clearAll() {
      written.clear();
      await overlay.clearAll();
    },
  };
}

/**
 * The app's storage: IndexedDB; read-only over a newer database; in memory when IndexedDB is unavailable
 * (for example a private window that blocks it).
 */
export async function createStorage(now: () => Date, name: string = DB_NAME): Promise<StoragePort> {
  try {
    return createIdbStorage(await openStorageDb(name), now);
  } catch (error) {
    if (isDomError(error, 'VersionError')) {
      console.warn('Sleep Reminder: data saved by a newer app version; running read-only.');
      try {
        // Without a version, IndexedDB opens the existing database as it is (no upgrade).
        const db: Database = await openDB<SleepReminderDB>(name, undefined, {
          blocking() {
            // An even newer version waits to upgrade (QA-011): let it. Reads then fall back to what
            // this session wrote; a reload starts the newer app.
            db.close();
          },
        });
        return createReadOnlyStorage(db);
      } catch (readError) {
        console.warn('Sleep Reminder: cannot read the newer database.', readError);
      }
    } else {
      console.warn('Sleep Reminder: IndexedDB unavailable; data stays in memory.', error);
    }
    return createMemoryStorage();
  }
}

import { openDB, unwrap } from 'idb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SleepLogEntry, StoragePort } from '../contracts';
import { SLEEP_VALUE } from '../contracts';
import type { Database, Migration, SleepReminderDB } from './storage';
import {
  DB_NAME,
  DB_VERSION,
  MIGRATIONS,
  createIdbStorage,
  createStorage,
  openStorageDb,
} from './storage';

const NOW = new Date('2026-12-04T10:00:00.000Z');
const now = (): Date => NOW;
let counter = 0;
const uniqueName = (): string => `sleep-reminder-test-${++counter}`;
const open: Database[] = [];

async function openTracked(name: string, migrations?: readonly Migration[]): Promise<Database> {
  const db = await openStorageDb(name, migrations);
  open.push(db);
  return db;
}

afterEach(() => {
  for (const db of open.splice(0)) db.close();
});

function entry(
  night: string,
  time = '01:12',
  source: SleepLogEntry['source'] = 'usage-events',
): SleepLogEntry {
  return {
    night,
    at: `${night}T${time}:00+07:00`,
    value: SLEEP_VALUE,
    source,
    createdAt: NOW.toISOString(),
  };
}

describe('IndexedDB storage', () => {
  async function storage(): Promise<StoragePort> {
    return createIdbStorage(await openTracked(uniqueName()), now);
  }

  it('creates the v1 stores of ARCHITECTURE §8', async () => {
    const db = await openTracked(uniqueName());
    expect(DB_NAME).toBe('sleep-reminder');
    expect(db.version).toBe(1);
    expect([...db.objectStoreNames].sort()).toEqual(['settings', 'sleep_candidates', 'sleep_log']);
    expect(db.transaction('sleep_log').store.keyPath).toBe('night');
    expect(db.transaction('sleep_candidates').store.keyPath).toBe('at');
    expect(db.transaction('settings').store.keyPath).toBe('key');
  });

  it('round-trips settings and stamps updatedAt', async () => {
    const db = await openTracked(uniqueName());
    const port = createIdbStorage(db, now);
    expect(await port.getSetting('installSeed')).toBeUndefined();
    await port.setSetting('notificationPrefs', { morning: true, lunch: false, afternoon: true });
    await port.setSetting('outfitOverride', { outfit: 'chef', until: '2026-12-04T13:00:00.000Z' });
    expect(await port.getSetting('notificationPrefs')).toEqual({
      morning: true,
      lunch: false,
      afternoon: true,
    });
    expect(await port.getSetting('outfitOverride')).toEqual({
      outfit: 'chef',
      until: '2026-12-04T13:00:00.000Z',
    });
    expect(await db.get('settings', 'notificationPrefs')).toMatchObject({
      updatedAt: NOW.toISOString(),
    });
  });

  it('adds a sleep entry once per night and keeps the first one', async () => {
    const port = await storage();
    expect(await port.addSleepEntryIfAbsent(entry('2026-12-03', '01:12'))).toBe(true);
    expect(await port.addSleepEntryIfAbsent(entry('2026-12-03', '02:30', 'foreground'))).toBe(
      false,
    );
    expect(await port.listSleepEntries()).toEqual([entry('2026-12-03', '01:12')]);
  });

  it('never duplicates a night under concurrent backfills', async () => {
    const port = await storage();
    const results = await Promise.all([
      port.addSleepEntryIfAbsent(entry('2026-12-03', '01:12')),
      port.addSleepEntryIfAbsent(entry('2026-12-03', '01:40')),
      port.addSleepEntryIfAbsent(entry('2026-12-03', '02:00')),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await port.listSleepEntries()).toHaveLength(1);
  });

  it('lists entries newest first and clears only the diary', async () => {
    const port = await storage();
    await port.setSetting('installSeed', 'abc');
    for (const night of ['2026-11-30', '2026-12-03', '2026-12-01']) {
      await port.addSleepEntryIfAbsent(entry(night));
    }
    expect((await port.listSleepEntries()).map((e) => e.night)).toEqual([
      '2026-12-03',
      '2026-12-01',
      '2026-11-30',
    ]);
    await port.clearSleepEntries();
    expect(await port.listSleepEntries()).toEqual([]);
    expect(await port.getSetting('installSeed')).toBe('abc');
  });

  it('takes candidates in time order and removes them', async () => {
    const port = await storage();
    await port.addSleepCandidate({ night: '2026-12-03', at: 300 });
    await port.addSleepCandidate({ night: '2026-12-03', at: 100 });
    await port.addSleepCandidate({ night: '2026-12-03', at: 100 });
    expect(await port.takeSleepCandidates()).toEqual([
      { night: '2026-12-03', at: 100 },
      { night: '2026-12-03', at: 300 },
    ]);
    expect(await port.takeSleepCandidates()).toEqual([]);
  });

  it('clearAll removes settings, entries and candidates', async () => {
    const port = await storage();
    await port.setSetting('onboardingDone', true);
    await port.addSleepEntryIfAbsent(entry('2026-12-03'));
    await port.addSleepCandidate({ night: '2026-12-03', at: 1 });
    await port.clearAll();
    expect(await port.getSetting('onboardingDone')).toBeUndefined();
    expect(await port.listSleepEntries()).toEqual([]);
    expect(await port.takeSleepCandidates()).toEqual([]);
  });

  it('keeps the data when the app is opened again', async () => {
    const name = uniqueName();
    const first = await openStorageDb(name);
    await createIdbStorage(first, now).addSleepEntryIfAbsent(entry('2026-12-03'));
    first.close();
    const port = createIdbStorage(await openTracked(name), now);
    expect(await port.listSleepEntries()).toEqual([entry('2026-12-03')]);
  });
});

/**
 * Migration harness (ARCHITECTURE §8, AGENTS.md §7): for every earlier version, create a database at that
 * version, fill it with the data of each version up to it, open it with the current code and check that
 * everything is intact. A new version adds its fixture below.
 */
const FIXTURES: readonly {
  write(db: Database): Promise<void>;
  check(port: StoragePort): Promise<void>;
}[] = [
  // v1
  {
    async write(db) {
      const updatedAt = NOW.toISOString();
      await db.put('settings', { key: 'installSeed', value: 'feedc0de', updatedAt });
      await db.put('settings', {
        key: 'notificationPrefs',
        value: { morning: true, lunch: false, afternoon: true },
        updatedAt,
      });
      await db.put('settings', { key: 'onboardingDone', value: true, updatedAt });
      await db.add('sleep_log', entry('2026-12-02', '23:41'));
      await db.add('sleep_log', entry('2026-12-03', '01:12', 'foreground'));
      await db.put('sleep_candidates', { night: '2026-12-03', at: 1_796_400_000_000 });
    },
    async check(port) {
      expect(await port.getSetting('installSeed')).toBe('feedc0de');
      expect(await port.getSetting('notificationPrefs')).toEqual({
        morning: true,
        lunch: false,
        afternoon: true,
      });
      expect(await port.getSetting('onboardingDone')).toBe(true);
      expect(await port.listSleepEntries()).toEqual([
        entry('2026-12-03', '01:12', 'foreground'),
        entry('2026-12-02', '23:41'),
      ]);
      expect(await port.takeSleepCandidates()).toEqual([
        { night: '2026-12-03', at: 1_796_400_000_000 },
      ]);
    },
  },
];

async function upgradeKeepsData(migrations: readonly Migration[]): Promise<void> {
  for (let from = 1; from <= migrations.length; from++) {
    const name = uniqueName();
    const old = await openStorageDb(name, migrations.slice(0, from));
    for (const fixture of FIXTURES.slice(0, from)) await fixture.write(old);
    old.close();
    const db = await openTracked(name, migrations);
    expect(db.version).toBe(migrations.length);
    const port = createIdbStorage(db, now);
    for (const fixture of FIXTURES.slice(0, from)) await fixture.check(port);
  }
}

describe('migrations', () => {
  it('has a fixture for every version', () => {
    expect(FIXTURES).toHaveLength(DB_VERSION);
  });

  it('every earlier version upgrades to the current one with its data intact', async () => {
    await upgradeKeepsData(MIGRATIONS);
  });

  it('accepts an additive future version', async () => {
    const additive: Migration = (db) => {
      unwrap(db).createObjectStore('future_store', { keyPath: 'id' });
    };
    await upgradeKeepsData([...MIGRATIONS, additive]);
  });

  it('catches a destructive migration (negative control)', async () => {
    const destructive: Migration = (_db, tx) => {
      void tx.objectStore('sleep_log').clear();
    };
    await expect(upgradeKeepsData([...MIGRATIONS, destructive])).rejects.toThrow();
  });
});

describe('createStorage', () => {
  it('opens the IndexedDB storage', async () => {
    const name = uniqueName();
    const port = await createStorage(now, name);
    await port.setSetting('installSeed', 'x1');
    const db = await openTracked(name);
    expect((await db.get('settings', 'installSeed'))?.value).toBe('x1');
  });

  it('runs read-only on a database written by a newer app version and never changes it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const name = uniqueName();
    const newer: Migration[] = [
      ...MIGRATIONS,
      (db) => {
        unwrap(db).createObjectStore('future_store', { keyPath: 'id' });
      },
    ];
    const future = await openStorageDb(name, newer);
    await FIXTURES[0]?.write(future);
    future.close();

    const port = await createStorage(now, name);
    expect(warn).toHaveBeenCalled();
    expect(await port.getSetting('installSeed')).toBe('feedc0de');
    await port.setSetting('installSeed', 'changed-in-memory');
    expect(await port.getSetting('installSeed')).toBe('changed-in-memory');
    expect(await port.addSleepEntryIfAbsent(entry('2026-12-04'))).toBe(false);
    await port.clearSleepEntries();
    await port.clearAll();
    expect(await port.listSleepEntries()).toHaveLength(2);

    const check = await openDB<SleepReminderDB>(name);
    expect(check.version).toBe(newer.length);
    expect((await check.get('settings', 'installSeed'))?.value).toBe('feedc0de');
    expect(await check.getAll('sleep_log')).toHaveLength(2);
    expect(await check.count('sleep_candidates')).toBe(1);
    check.close();
  });

  it('never blocks an even newer version while it runs read-only (QA-011)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const name = uniqueName();
    const newer: Migration[] = [
      ...MIGRATIONS,
      (db) => {
        unwrap(db).createObjectStore('future_store', { keyPath: 'id' });
      },
    ];
    const future = await openStorageDb(name, newer);
    await FIXTURES[0]?.write(future);
    future.close();
    const port = await createStorage(now, name);
    expect(await port.getSetting('installSeed')).toBe('feedc0de');

    let blocked = false;
    const upgrade = openDB(name, newer.length + 1, {
      upgrade(db) {
        db.createObjectStore('later_store', { keyPath: 'id' });
      },
      blocked() {
        blocked = true;
      },
    }).then((db) => {
      db.close();
      return 'upgraded';
    });
    const timeout = new Promise<string>((resolve) => setTimeout(() => resolve('blocked'), 1000));
    expect(await Promise.race([upgrade, timeout])).toBe('upgraded');
    expect(blocked).toBe(false);
    // The read-only app keeps running on what this session wrote.
    await port.setSetting('installSeed', 'in-memory');
    expect(await port.getSetting('installSeed')).toBe('in-memory');
    expect(await port.listSleepEntries()).toEqual([]);
  });

  it('keeps data in memory when IndexedDB is unavailable', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('indexedDB', undefined);
    const port = await createStorage(now, uniqueName());
    expect(warn).toHaveBeenCalled();
    await port.setSetting('installSeed', 'mem');
    expect(await port.getSetting('installSeed')).toBe('mem');
    expect(await port.addSleepEntryIfAbsent(entry('2026-12-03'))).toBe(true);
    expect(await port.addSleepEntryIfAbsent(entry('2026-12-03'))).toBe(false);
  });
});

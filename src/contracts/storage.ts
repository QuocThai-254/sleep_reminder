import type { Locale } from './i18n';
import type { NotificationPrefs } from './notifications';
import type { OutfitOverride } from './outfit';
import type { SleepLogEntry } from './sleep';
import type { DayKey } from './time';

/** Values of the `settings` store, by key (ARCHITECTURE §8). */
export interface SettingValues {
  /** 16 random bytes as hex, created on first run. */
  installSeed: string;
  notificationPrefs: NotificationPrefs;
  outfitOverride: OutfitOverride | null;
  onboardingDone: boolean;
  /** ISO 8601 instant of the last plan sync. */
  planSyncedAt: string;
  /** Web preview only: saved debug time travel. */
  debugClock: { offsetMs: number; speed: number } | null;
  /** UI language picked in Settings; `null` follows the device (`LANGUAGE_SETTING`). */
  language: Locale | null;
}
export type SettingKey = keyof SettingValues;

/** Local-only persistence (IndexedDB on web and Android). Each method is one transaction. */
export interface StoragePort {
  getSetting<K extends SettingKey>(key: K): Promise<SettingValues[K] | undefined>;
  setSetting<K extends SettingKey>(key: K, value: SettingValues[K]): Promise<void>;
  /** Adds the entry unless its night exists; resolves `false` when the night exists. */
  addSleepEntryIfAbsent(entry: SleepLogEntry): Promise<boolean>;
  /** Newest first. */
  listSleepEntries(): Promise<SleepLogEntry[]>;
  clearSleepEntries(): Promise<void>;
  addSleepCandidate(c: { night: DayKey; at: number }): Promise<void>;
  /** Returns and removes all candidates. */
  takeSleepCandidates(): Promise<{ night: DayKey; at: number }[]>;
  /** Debug reset: removes every setting, entry and candidate. */
  clearAll(): Promise<void>;
}

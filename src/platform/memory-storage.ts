/**
 * In-memory StoragePort: fallback when IndexedDB is unavailable, overlay of the read-only mode, and test
 * double. Nothing survives a reload.
 */
import type { DayKey, SettingValues, SleepLogEntry, StoragePort } from '../contracts';

export function createMemoryStorage(): StoragePort {
  let settings: Partial<SettingValues> = {};
  const entries = new Map<DayKey, SleepLogEntry>();
  const candidates = new Map<number, { night: DayKey; at: number }>();
  return {
    getSetting(key) {
      return Promise.resolve(structuredClone(settings[key]));
    },
    setSetting(key, value) {
      settings[key] = structuredClone(value);
      return Promise.resolve();
    },
    addSleepEntryIfAbsent(entry) {
      if (entries.has(entry.night)) return Promise.resolve(false);
      entries.set(entry.night, { ...entry });
      return Promise.resolve(true);
    },
    listSleepEntries() {
      const list = [...entries.values()].sort((a, b) => b.night.localeCompare(a.night));
      return Promise.resolve(list.map((entry) => ({ ...entry })));
    },
    clearSleepEntries() {
      entries.clear();
      return Promise.resolve();
    },
    addSleepCandidate(candidate) {
      candidates.set(candidate.at, { night: candidate.night, at: candidate.at });
      return Promise.resolve();
    },
    takeSleepCandidates() {
      const taken = [...candidates.values()].sort((a, b) => a.at - b.at);
      candidates.clear();
      return Promise.resolve(taken);
    },
    clearAll() {
      settings = {};
      entries.clear();
      candidates.clear();
      return Promise.resolve();
    },
  };
}

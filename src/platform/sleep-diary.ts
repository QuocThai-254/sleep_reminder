/**
 * Sleep diary runtime (ARCHITECTURE §7.5). Runs on app start and resume; never in the background.
 * With usage access (B) the nights of the last week without an entry are analysed from the device's
 * own screen/lock log; without it (C) screen-off marks recorded while the app was open become entries
 * when the user did not come back to the app for the quiet period and past the anchor.
 */
import type { Clock, DayKey, Platform, SleepLogEntry } from '../contracts';
import { DEFAULT_SLEEP_DETECT_CONFIG, SLEEP_VALUE } from '../contracts';
import { detectSleepOnset, latestNight, nightOf, nightWindow, previousNight } from '../core/sleep';

/** Nights checked on every run, the current one included (Android keeps usage events a few days). */
export const BACKFILL_NIGHTS = 7;
/** Hours of events read before the earliest onset of the oldest night (state before 18:00). */
const LEAD_IN_MS = 6 * 3_600_000;
/** onPause and onStop record the same screen-off: marks this close together are one mark. */
const MARK_MERGE_MS = 5000;
const QUIET_MS = DEFAULT_SLEEP_DETECT_CONFIG.quietMinutes * 60_000;

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** ISO 8601 local time with offset and seconds, e.g. `2026-12-05T01:12:00+07:00`. */
export function toLocalIso(ms: number): string {
  const d = new Date(ms);
  const offset = -d.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return (
    `${String(d.getFullYear()).padStart(4, '0')}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` +
    `T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}` +
    `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`
  );
}

function mergeMarks(marks: readonly number[]): number[] {
  const merged: number[] = [];
  for (const at of [...marks].filter(Number.isFinite).sort((a, b) => a - b)) {
    const last = merged.at(-1);
    if (last === undefined || at - last > MARK_MERGE_MS) merged.push(at);
  }
  return merged;
}

async function diaryPass({ platform, clock }: { platform: Platform; clock: Clock }): Promise<{
  added: number;
}> {
  const { storage, screenEvents } = platform;
  const now = clock.now();
  const nowMs = now.getTime();
  const existing = new Set((await storage.listSleepEntries()).map((entry) => entry.night));
  let added = 0;
  const add = async (night: DayKey, at: number, source: SleepLogEntry['source']): Promise<void> => {
    const entry: SleepLogEntry = {
      night,
      at: toLocalIso(at),
      value: SLEEP_VALUE,
      source,
      createdAt: now.toISOString(),
    };
    if (await storage.addSleepEntryIfAbsent(entry)) added++;
    existing.add(night);
  };

  // Marks are stored before they are judged, so a crash in between cannot lose them.
  for (const at of mergeMarks(await screenEvents.consumeForegroundScreenOffs())) {
    const night = nightOf(at);
    if (night !== null) await storage.addSleepCandidate({ night, at });
  }
  const candidates = await storage.takeSleepCandidates();

  const status = await screenEvents.status();
  if (status.supported && status.granted) {
    // B is authoritative: the candidates taken above are dropped.
    const newest = latestNight(nowMs);
    const nights = Array.from({ length: BACKFILL_NIGHTS }, (_, k) =>
      previousNight(newest, k),
    ).filter((night) => !existing.has(night));
    const oldest = nights.at(-1);
    if (oldest === undefined) return { added };
    const events = await screenEvents.query(nightWindow(oldest).earliest - LEAD_IN_MS, nowMs);
    for (const night of nights) {
      const onset = detectSleepOnset(events, night, nowMs);
      if (onset !== null) await add(night, onset, 'usage-events');
    }
    return { added };
  }

  // C: this run is the first resume since the marks, so each night's latest mark started a stretch that
  // lasted until now; it counts when it reached the quiet period and the anchor.
  const latestMark = new Map<DayKey, number>();
  for (const { night, at } of candidates) {
    latestMark.set(night, Math.max(latestMark.get(night) ?? Number.NEGATIVE_INFINITY, at));
  }
  for (const [night, at] of [...latestMark].sort((a, b) => a[1] - b[1])) {
    if (existing.has(night)) continue;
    if (nowMs - at >= QUIET_MS && nowMs > nightWindow(night).anchor)
      await add(night, at, 'foreground');
  }
  return { added };
}

const running = new WeakMap<Platform, Promise<{ added: number }>>();

/** Adds diary entries for recent nights; concurrent calls share one pass. */
export function runSleepDiary(deps: {
  platform: Platform;
  clock: Clock;
}): Promise<{ added: number }> {
  const current = running.get(deps.platform);
  if (current) return current;
  const pass = diaryPass(deps).finally(() => running.delete(deps.platform));
  running.set(deps.platform, pass);
  return pass;
}

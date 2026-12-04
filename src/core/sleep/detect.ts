/**
 * Sleep-onset detection for the hidden sleep diary (PROJECT F7, ARCHITECTURE §7.4).
 * Pure: no DOM, no clock, no platform. Times are epoch milliseconds; windows use local device time.
 */
import type { DayKey, NightBounds, ScreenEvent, SleepDetectConfig } from '../../contracts';
import { DEFAULT_SLEEP_DETECT_CONFIG } from '../../contracts';

const MINUTE_MS = 60_000;
const SECOND_MS = 1000;

const pad2 = (n: number): string => String(n).padStart(2, '0');

function parseClockTime(value: string): [number, number] {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new RangeError(`Expected HH:MM, got "${value}".`);
  return [Number(match[1]), Number(match[2])];
}

function parseDayKey(value: DayKey): [number, number, number] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new RangeError(`Expected YYYY-MM-DD, got "${value}".`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function localDayKey(d: Date): DayKey {
  return `${String(d.getFullYear()).padStart(4, '0')}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Epoch-ms bounds of night `night` (the evening date): earliest on N, anchor and end on N+1, local time. */
export function nightWindow(night: DayKey, cfg: Partial<SleepDetectConfig> = {}): NightBounds {
  const config = { ...DEFAULT_SLEEP_DETECT_CONFIG, ...cfg };
  const [year, month, day] = parseDayKey(night);
  const at = (dayOffset: number, clockTime: string): number => {
    const [hours, minutes] = parseClockTime(clockTime);
    return new Date(year, month - 1, day + dayOffset, hours, minutes).getTime();
  };
  return { earliest: at(0, config.earliest), anchor: at(1, config.anchor), end: at(1, config.end) };
}

/** The night whose window `[earliest, end)` contains `atMs`, or `null` in the daytime gap. */
export function nightOf(atMs: number, cfg: Partial<SleepDetectConfig> = {}): DayKey | null {
  const d = new Date(atMs);
  const today = localDayKey(d);
  const yesterday = localDayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
  for (const night of [yesterday, today]) {
    const { earliest, end } = nightWindow(night, cfg);
    if (earliest <= atMs && atMs < end) return night;
  }
  return null;
}

/** The latest night whose window has started at `nowMs` (the current night after `earliest`). */
export function latestNight(nowMs: number, cfg: Partial<SleepDetectConfig> = {}): DayKey {
  const d = new Date(nowMs);
  const today = localDayKey(d);
  return nightWindow(today, cfg).earliest <= nowMs
    ? today
    : localDayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
}

/** Day key `days` local dates before `night`. */
export function previousNight(night: DayKey, days = 1): DayKey {
  const [year, month, day] = parseDayKey(night);
  return localDayKey(new Date(year, month - 1, day - days));
}

/** A period of real phone use. `end` is `null` while it is still going on at `now`. */
interface UnlockedSession {
  start: number;
  end: number | null;
  /** Started or confirmed by an unlock; otherwise the screen came on while no keyguard was showing. */
  explicit: boolean;
}

/**
 * Unlocked sessions (ARCHITECTURE §7.4 steps 1–2), from a keyguard state machine:
 * - a session starts at `unlock` while the screen is on (or at `screen-on` right after an unlock that
 *   was logged while the screen was still off, e.g. fingerprint wake-and-unlock);
 * - a `screen-on` while the keyguard is not showing (no lock screen at all, or the screen came back
 *   within the lock delay after a timeout) also starts a session, but such an implicit session counts
 *   only when it lasts at least `minImplicitMs`; shorter ones are notification wake-ups;
 * - a screen-on while the keyguard is showing is never use (notification wake-ups, raise to wake);
 * - a session ends at `screen-off`, `lock`, `shutdown` or `startup`.
 * Without any `lock`/`unlock` event in the data (phone without a lock screen) every session is implicit.
 */
function unlockedSessions(
  events: readonly ScreenEvent[],
  nowMs: number,
  minImplicitMs: number,
): UnlockedSession[] {
  const sorted = events.filter((event) => event.at <= nowMs).sort((a, b) => a.at - b.at);
  const hasKeyguard = sorted.some((event) => event.type === 'lock' || event.type === 'unlock');
  const sessions: UnlockedSession[] = [];
  let screenOn = false;
  let locked = hasKeyguard;
  let unlockedWhileOff = false;
  let current: UnlockedSession | null = null;

  const close = (at: number): void => {
    if (current === null) return;
    current.end = at;
    sessions.push(current);
    current = null;
  };

  for (const { type, at } of sorted) {
    switch (type) {
      case 'screen-on':
        if (current === null && !locked)
          current = { start: at, end: null, explicit: unlockedWhileOff };
        screenOn = true;
        unlockedWhileOff = false;
        break;
      case 'unlock':
        locked = false;
        if (current !== null) current.explicit = true;
        else if (screenOn) current = { start: at, end: null, explicit: true };
        else unlockedWhileOff = true;
        break;
      case 'screen-off':
        screenOn = false;
        unlockedWhileOff = false;
        close(at);
        break;
      case 'lock':
        locked = true;
        unlockedWhileOff = false;
        close(at);
        break;
      case 'shutdown':
      case 'startup':
        screenOn = false;
        locked = hasKeyguard;
        unlockedWhileOff = false;
        close(at);
        break;
    }
  }
  if (current !== null) sessions.push(current);
  return sessions.filter(
    (session) => session.explicit || (session.end ?? nowMs) - session.start >= minImplicitMs,
  );
}

/**
 * Sleep onset of night `night` in epoch ms, or `null` (ARCHITECTURE §7.4, PROJECT AC7.1–AC7.2).
 *
 * Phone-free stretches run from the end of one unlocked session to the start of the next (or to `now`
 * while still going on); the time before the first session in the data is a stretch of unknown start.
 * The first stretch that lasts at least `quietMinutes`, starts before `end` and is still going on after
 * `anchor` decides the night: its start is returned when it is at or after `earliest`; a stretch that
 * began earlier (phone untouched since the afternoon) means nothing is logged for the night.
 * `null` is also returned while undecided (a stretch still going on is shorter than `quietMinutes` or has
 * not reached `anchor` yet); callers retry later. Events after `nowMs` are ignored, so the data may span
 * several days.
 */
export function detectSleepOnset(
  events: readonly ScreenEvent[],
  night: DayKey,
  nowMs: number,
  cfg: Partial<SleepDetectConfig> = {},
): number | null {
  const config = { ...DEFAULT_SLEEP_DETECT_CONFIG, ...cfg };
  const { earliest, anchor, end } = nightWindow(night, config);
  const quietMs = config.quietMinutes * MINUTE_MS;
  const sessions = unlockedSessions(events, nowMs, config.noKeyguardMinSessionSeconds * SECOND_MS);

  let stretchStart = Number.NEGATIVE_INFINITY;
  for (let i = 0; i <= sessions.length; i++) {
    if (stretchStart >= end) return null;
    const next = sessions[i];
    // `next` undefined: the stretch is still going on at `now`.
    const stretchEnd = next?.start ?? nowMs;
    const qualifies = stretchEnd - stretchStart >= quietMs && stretchEnd > anchor;
    if (qualifies) return stretchStart >= earliest ? stretchStart : null;
    if (next === undefined || next.end === null) return null;
    stretchStart = next.end;
  }
  return null;
}

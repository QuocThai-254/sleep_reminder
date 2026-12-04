/**
 * Local calendar helpers. All schedule times are local device time; day keys are `YYYY-MM-DD` in local
 * time (AGENTS.md §4, §7). Pure: callers pass the instant, nothing here reads the system time.
 */
import type { DayKey } from '../contracts';

export const MINUTES_PER_DAY = 24 * 60;
const DAY_MS = 86_400_000;
/** Day 0 of the message cycles (ARCHITECTURE §6). */
export const CYCLE_EPOCH: DayKey = '2026-01-01';

const pad = (n: number, width = 2): string => String(n).padStart(width, '0');

/** Local calendar date of `d` as `YYYY-MM-DD`. */
export function dayKeyOf(d: Date): DayKey {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** UTC midnight of a calendar date, as epoch ms (also correct for years 0–99). */
function utcMidnight(year: number, month: number, day: number): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getTime();
}

function dayKeyOfUtc(ms: number): DayKey {
  const d = new Date(ms);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** `[year, month 1–12, day]` of a real calendar date; throws a RangeError otherwise. */
export function parseDayKey(key: DayKey): [number, number, number] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (match) {
    const parts: [number, number, number] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (dayKeyOfUtc(utcMidnight(...parts)) === key) return parts;
  }
  throw new RangeError(`Expected a day key YYYY-MM-DD, got "${key}".`);
}

/** The day key `days` calendar days after `key` (before it when negative). */
export function addDays(key: DayKey, days: number): DayKey {
  return dayKeyOfUtc(utcMidnight(...parseDayKey(key)) + days * DAY_MS);
}

/** Whole calendar days from `CYCLE_EPOCH` to `key` (negative before it), whatever the time zone. */
export function dayIndexOf(key: DayKey): number {
  const epoch = utcMidnight(...parseDayKey(CYCLE_EPOCH));
  return Math.round((utcMidnight(...parseDayKey(key)) - epoch) / DAY_MS);
}

/**
 * The local instant `minute` minutes after the local midnight of `key`, by the wall clock; 1440 and
 * more roll over into the following days (00:20 of the next day is `atLocal(key, 1460)`).
 */
export function atLocal(key: DayKey, minute: number): Date {
  const dayOffset = Math.floor(minute / MINUTES_PER_DAY);
  const minuteOfThatDay = minute - dayOffset * MINUTES_PER_DAY;
  const [year, month, day] = parseDayKey(dayOffset === 0 ? key : addDays(key, dayOffset));
  const date = new Date(
    year,
    month - 1,
    day,
    Math.floor(minuteOfThatDay / 60),
    minuteOfThatDay % 60,
  );
  if (year < 100) date.setFullYear(year); // the Date constructor maps the years 0–99 to 1900–1999
  return date;
}

/** Minutes after the local midnight of `d`, by the wall clock. */
export const minuteOfDay = (d: Date): number => d.getHours() * 60 + d.getMinutes();

/** Local midnight at the start of the date of `d`. */
export const startOfLocalDay = (d: Date): Date => atLocal(dayKeyOf(d), 0);

/** `HH:MM`, local time. */
export const formatClockTime = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** `YYYY-MM-DDTHH:MM`, local time (the value of an `<input type="datetime-local">`). */
export const formatLocalDateTime = (d: Date): string => `${dayKeyOf(d)}T${formatClockTime(d)}`;

/**
 * Parses `YYYY-MM-DDTHH:MM` or `YYYY-MM-DDTHH:MM:SS` as a local time; `null` when malformed or when
 * that wall-clock time does not exist (for example inside a daylight-saving gap).
 */
export function parseLocalDateTime(value: string): Date | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return null;
  const key = match[1] ?? '';
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  const seconds = Number(match[4] ?? 0);
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  try {
    const date = atLocal(key, hours * 60 + minutes);
    date.setSeconds(seconds);
    const exact =
      dayKeyOf(date) === key && date.getHours() === hours && date.getMinutes() === minutes;
    return exact ? date : null;
  } catch {
    return null;
  }
}

/**
 * STUB written by session 01; owner: session 05 (T42).
 * `nightWindow` follows ARCHITECTURE §7.4; `detectSleepOnset` returns `null` until T42 implements the
 * pure detection with its unit tests (PROJECT AC7.6).
 */
import type { DayKey, NightBounds, ScreenEvent, SleepDetectConfig } from '../../contracts';
import { DEFAULT_SLEEP_DETECT_CONFIG } from '../../contracts';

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

/** Sleep onset of `night` in epoch ms, or `null`. The stub never detects anything. */
export function detectSleepOnset(
  _events: readonly ScreenEvent[],
  _night: DayKey,
  _nowMs: number,
  _cfg?: Partial<SleepDetectConfig>,
): number | null {
  return null;
}

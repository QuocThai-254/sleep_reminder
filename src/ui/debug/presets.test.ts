/** @vitest-environment node */
import { describe, expect, it } from 'vitest';
import type { DayKey, ScreenEvent } from '../../contracts';
import { addDays, atLocal, formatClockTime } from '../../core';
import { SLEEP_PRESETS, diaryNightFor, presetEvents } from './presets';

const NIGHT = '2026-12-03';
const MINUTE = 60_000;

/**
 * Independent reading of ARCHITECTURE §7.4, only to check the presets' expected results: unlocked
 * sessions (or screen-on periods of at least 30 s on a phone without a lock screen), and the first
 * session end E in [18:00, 08:00) with a phone-free stretch of 20 min that is still going on at 00:20.
 */
function referenceOnset(
  events: readonly ScreenEvent[],
  night: DayKey,
  nowMs: number,
): number | null {
  const earliest = atLocal(night, 18 * 60).getTime();
  const anchor = atLocal(addDays(night, 1), 20).getTime();
  const end = atLocal(addDays(night, 1), 8 * 60).getTime();
  const keyguard = events.some((e) => e.type === 'lock' || e.type === 'unlock');
  const sessions: { start: number; end: number }[] = [];
  let screenOnAt: number | null = null;
  let unlockedAt: number | null = null;
  for (const e of events) {
    if (e.type === 'screen-on') screenOnAt = e.at;
    if (e.type === 'unlock' && screenOnAt !== null) unlockedAt ??= e.at;
    if (e.type === 'screen-off' || e.type === 'shutdown') {
      if (keyguard && unlockedAt !== null) sessions.push({ start: unlockedAt, end: e.at });
      if (!keyguard && screenOnAt !== null && e.at - screenOnAt >= 30_000) {
        sessions.push({ start: screenOnAt, end: e.at });
      }
      screenOnAt = null;
      unlockedAt = null;
    }
  }
  for (const [i, session] of sessions.entries()) {
    const next = sessions[i + 1]?.start ?? nowMs;
    const quiet = next - session.end >= 20 * MINUTE;
    if (session.end >= earliest && session.end < end && quiet && next > anchor) return session.end;
  }
  return null;
}

describe('sleep diary presets', () => {
  it('have unique ids and cover AC7.6 with logged and empty nights', () => {
    expect(new Set(SLEEP_PRESETS.map((p) => p.id)).size).toBe(SLEEP_PRESETS.length);
    expect(SLEEP_PRESETS.filter((p) => p.expected === null).length).toBeGreaterThanOrEqual(3);
    expect(SLEEP_PRESETS.filter((p) => p.expected !== null).length).toBeGreaterThanOrEqual(4);
  });

  it.each(SLEEP_PRESETS.map((p) => [p.label, p] as const))(
    '"%s" gives its expected result under ARCHITECTURE §7.4',
    (_label, preset) => {
      const events = presetEvents(preset, NIGHT);
      const queryEnd = atLocal(addDays(NIGHT, 1), 20 * 60).getTime();
      const onset = referenceOnset(events, NIGHT, queryEnd);
      expect(onset === null ? null : formatClockTime(new Date(onset))).toBe(preset.expected);
    },
  );

  it('produce sorted events inside the diary query range of the night (12:00 → 20:00 next day)', () => {
    const from = atLocal(NIGHT, 12 * 60).getTime();
    const to = atLocal(addDays(NIGHT, 1), 20 * 60).getTime();
    for (const preset of SLEEP_PRESETS) {
      const events = presetEvents(preset, NIGHT);
      expect(events.length).toBeGreaterThan(0);
      expect(events.map((e) => e.at)).toEqual([...events.map((e) => e.at)].sort((a, b) => a - b));
      for (const e of events) {
        expect(e.at).toBeGreaterThanOrEqual(from);
        expect(e.at).toBeLessThan(to);
      }
    }
  });

  it('keep notification wake-ups free of unlocks and the no-lock night free of lock events', () => {
    const noLock = SLEEP_PRESETS.find((p) => p.id === 'no-lock-2345');
    const types = new Set(presetEvents(noLock!, NIGHT).map((e) => e.type));
    expect(types).toEqual(new Set(['screen-on', 'screen-off']));
    const peeks = presetEvents(
      SLEEP_PRESETS.find((p) => p.id === 'notifications-only')!,
      NIGHT,
    );
    expect(peeks.filter((e) => e.type === 'unlock')).toHaveLength(1);
  });

  it('target the latest night that has ended', () => {
    expect(diaryNightFor(new Date(2026, 11, 4, 8, 0))).toBe('2026-12-03');
    expect(diaryNightFor(new Date(2026, 11, 4, 23, 30))).toBe('2026-12-03');
    expect(diaryNightFor(new Date(2026, 11, 4, 7, 59))).toBe('2026-12-02');
    expect(diaryNightFor(new Date(2027, 0, 1, 2, 0))).toBe('2026-12-30');
  });
});

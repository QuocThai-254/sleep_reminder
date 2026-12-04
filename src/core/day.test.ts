/** @vitest-environment node */
import { describe, expect, it } from 'vitest';
import {
  addDays,
  atLocal,
  dayIndexOf,
  dayKeyOf,
  formatClockTime,
  formatLocalDateTime,
  minuteOfDay,
  parseDayKey,
  parseLocalDateTime,
  startOfLocalDay,
} from './day';

describe('day keys', () => {
  it('formats the local date with zero padding', () => {
    expect(dayKeyOf(new Date(2026, 11, 4, 23, 59))).toBe('2026-12-04');
    expect(dayKeyOf(new Date(2027, 0, 5, 0, 0))).toBe('2027-01-05');
  });

  it('parses real dates only', () => {
    expect(parseDayKey('2028-02-29')).toEqual([2028, 2, 29]);
    for (const bad of ['2027-02-29', '2026-13-01', '2026-12-4', '2026/12/04', '']) {
      expect(() => parseDayKey(bad)).toThrow(RangeError);
    }
  });

  it('adds calendar days across months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2026-12-04', 0)).toBe('2026-12-04');
    expect(addDays('2026-01-01', 365)).toBe('2027-01-01');
  });

  it('counts days from 2026-01-01 (message cycles, ARCHITECTURE §6)', () => {
    expect(dayIndexOf('2026-01-01')).toBe(0);
    expect(dayIndexOf('2026-12-04')).toBe(337);
    expect(dayIndexOf('2025-12-31')).toBe(-1);
    expect(dayIndexOf('2028-03-01')).toBe(365 + 365 + 59 + 1);
  });
});

describe('local times', () => {
  it('builds wall-clock times and rolls over past midnight', () => {
    expect(atLocal('2026-12-04', 8 * 60)).toEqual(new Date(2026, 11, 4, 8, 0));
    expect(atLocal('2026-12-04', 24 * 60 + 20)).toEqual(new Date(2026, 11, 5, 0, 20));
    expect(atLocal('2026-12-31', 24 * 60 + 20)).toEqual(new Date(2027, 0, 1, 0, 20));
    expect(atLocal('2026-12-04', -60)).toEqual(new Date(2026, 11, 3, 23, 0));
  });

  it('reads minutes, midnight and clock strings', () => {
    const at = new Date(2026, 11, 4, 13, 7, 42);
    expect(minuteOfDay(at)).toBe(13 * 60 + 7);
    expect(startOfLocalDay(at)).toEqual(new Date(2026, 11, 4, 0, 0));
    expect(formatClockTime(at)).toBe('13:07');
    expect(formatLocalDateTime(at)).toBe('2026-12-04T13:07');
  });

  it('parses datetime-local values', () => {
    expect(parseLocalDateTime('2026-12-04T19:30')).toEqual(new Date(2026, 11, 4, 19, 30));
    expect(parseLocalDateTime('2026-12-04T19:30:15')).toEqual(new Date(2026, 11, 4, 19, 30, 15));
    for (const bad of ['2026-12-04 19:30', '2026-12-04T24:00', '2026-02-30T10:00', 'x', '']) {
      expect(parseLocalDateTime(bad)).toBeNull();
    }
  });
});

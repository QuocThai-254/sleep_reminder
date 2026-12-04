/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClock } from './clock';

describe('createClock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 4, 10, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('follows the device time by default', () => {
    const clock = createClock();
    vi.advanceTimersByTime(5000);
    expect(clock.now()).toEqual(new Date(2026, 11, 4, 10, 0, 5));
    expect(clock.state()).toEqual({ offsetMs: 0, speed: 1 });
  });

  it('travels, runs faster, resets and reports every jump', () => {
    const clock = createClock();
    const jumps = vi.fn();
    clock.onJump(jumps);
    clock.travel(new Date(2026, 11, 4, 19, 0));
    clock.setSpeed(60);
    vi.advanceTimersByTime(1000);
    expect(clock.now()).toEqual(new Date(2026, 11, 4, 19, 1));
    expect(clock.state()).toEqual({ offsetMs: 9 * 3_600_000 + 60_000 - 1000, speed: 60 });
    clock.reset();
    expect(clock.now()).toEqual(new Date(2026, 11, 4, 10, 0, 1));
    expect(jumps).toHaveBeenCalledTimes(3);
  });

  it('rejects a speed that is not positive', () => {
    expect(() => createClock().setSpeed(0)).toThrow(RangeError);
    expect(() => createClock().setSpeed(Number.NaN)).toThrow(RangeError);
  });

  it('rejects travel to an invalid date and stays where it was', () => {
    const clock = createClock();
    expect(() => clock.travel(new Date(Number.NaN))).toThrow(RangeError);
    expect(clock.now()).toEqual(new Date(2026, 11, 4, 10, 0));
  });

  it('keeps the speed when travelling and stops notifying after unsubscribe', () => {
    const clock = createClock();
    const jumps = vi.fn();
    const unsubscribe = clock.onJump(jumps);
    clock.setSpeed(600);
    clock.travel(new Date(2026, 11, 5, 7, 59));
    vi.advanceTimersByTime(100);
    expect(clock.now()).toEqual(new Date(2026, 11, 5, 8, 0));
    unsubscribe();
    clock.reset();
    expect(jumps).toHaveBeenCalledTimes(2);
    expect(clock.state()).toEqual({ offsetMs: 0, speed: 1 });
  });
});

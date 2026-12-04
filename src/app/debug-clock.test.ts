import { describe, expect, it, vi } from 'vitest';
import type { SettingKey, SettingValues } from '../contracts';
import { readDebugClock, validDebugClock } from './debug-clock';

/** Settings storage holding `saved` as the debug clock. */
function fakeStorage(saved: unknown) {
  const settings: Record<string, unknown> = { debugClock: saved };
  const storage = {
    getSetting: <K extends SettingKey>(key: K) =>
      Promise.resolve(settings[key] as SettingValues[K] | undefined),
    setSetting: <K extends SettingKey>(key: K, value: SettingValues[K]) => {
      settings[key] = value;
      return Promise.resolve();
    },
  };
  return { storage, settings, setSetting: vi.spyOn(storage, 'setSetting') };
}

describe('validDebugClock', () => {
  it('keeps a finite offset and a positive speed', () => {
    expect(validDebugClock({ offsetMs: -3_600_000, speed: 60 })).toEqual({
      offsetMs: -3_600_000,
      speed: 60,
    });
  });

  it('drops a clock whose offset is not a finite number', () => {
    for (const offsetMs of ['x', '5', Number.NaN, Number.POSITIVE_INFINITY, null, undefined]) {
      expect(validDebugClock({ offsetMs, speed: 1 })).toBeNull();
    }
    expect(validDebugClock(null)).toBeNull();
    expect(validDebugClock(42)).toBeNull();
  });

  it('reads a speed that is not a positive finite number as normal speed', () => {
    for (const speed of [0, -60, Number.NaN, Number.POSITIVE_INFINITY, '60', undefined]) {
      expect(validDebugClock({ offsetMs: 1000, speed })).toEqual({ offsetMs: 1000, speed: 1 });
    }
  });
});

describe('readDebugClock', () => {
  it('reads a valid clock without writing', async () => {
    const { storage, setSetting } = fakeStorage({ offsetMs: 1000, speed: 600 });
    await expect(readDebugClock(storage, vi.fn())).resolves.toEqual({ offsetMs: 1000, speed: 600 });
    expect(setSetting).not.toHaveBeenCalled();
  });

  it('reads an unreadable clock as none and clears it', async () => {
    const { storage, settings, setSetting } = fakeStorage({ offsetMs: 'x', speed: 1 });
    await expect(readDebugClock(storage, vi.fn())).resolves.toBeNull();
    expect(setSetting).toHaveBeenCalledWith('debugClock', null);
    expect(settings.debugClock).toBeNull();
  });

  it('reads no clock as none without writing', async () => {
    const { storage, setSetting } = fakeStorage(null);
    await expect(readDebugClock(storage, vi.fn())).resolves.toBeNull();
    expect(setSetting).not.toHaveBeenCalled();
  });

  it('still reads none when clearing the unreadable clock fails', async () => {
    const { storage, setSetting } = fakeStorage({ offsetMs: 'x', speed: 1 });
    const failure = new Error('storage is busy');
    setSetting.mockRejectedValue(failure);
    const onError = vi.fn();
    await expect(readDebugClock(storage, onError)).resolves.toBeNull();
    expect(onError).toHaveBeenCalledWith(failure);
  });
});

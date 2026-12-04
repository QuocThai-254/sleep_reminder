import { describe, expect, it, vi } from 'vitest';
import type { OutfitOverride, SettingKey, SettingValues } from '../contracts';
import { OUTFIT_IDS } from '../contracts';
import { readOutfitOverride, validOutfitOverride, wardrobeChoice } from './outfit-override';

// Ids come from the current contract, so the tests hold before and after outfits are renamed.
const KNOWN = OUTFIT_IDS[0];
const UNKNOWN = 'no-such-outfit';
const UNTIL = '2026-12-04T22:00:00.000Z';

/** Settings storage holding `saved` as the outfit pick. */
function fakeStorage(saved: unknown) {
  const settings: Record<string, unknown> = { outfitOverride: saved };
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

describe('validOutfitOverride', () => {
  it('keeps a pick of an outfit that exists, with a readable end', () => {
    const pick: OutfitOverride = { outfit: KNOWN, until: UNTIL };
    expect(validOutfitOverride(pick)).toEqual(pick);
  });

  it('drops a pick of an outfit that no longer exists, or with an unreadable end', () => {
    expect(validOutfitOverride({ outfit: UNKNOWN, until: UNTIL })).toBeNull();
    expect(validOutfitOverride({ outfit: KNOWN, until: 'later' })).toBeNull();
    expect(validOutfitOverride({ outfit: KNOWN })).toBeNull();
    expect(validOutfitOverride(null)).toBeNull();
    expect(validOutfitOverride(KNOWN)).toBeNull();
  });
});

describe('wardrobeChoice', () => {
  it('shows the picked outfit, or Auto when there is no pick or its outfit is gone', () => {
    expect(wardrobeChoice({ outfit: KNOWN, until: UNTIL })).toBe(KNOWN);
    expect(wardrobeChoice(null)).toBe('auto');
    expect(wardrobeChoice({ outfit: UNKNOWN, until: UNTIL } as unknown as OutfitOverride)).toBe(
      'auto',
    );
  });
});

describe('readOutfitOverride', () => {
  it('reads a valid pick without writing', async () => {
    const { storage, setSetting } = fakeStorage({ outfit: KNOWN, until: UNTIL });
    await expect(readOutfitOverride(storage, vi.fn())).resolves.toEqual({
      outfit: KNOWN,
      until: UNTIL,
    });
    expect(setSetting).not.toHaveBeenCalled();
  });

  it('reads a stale pick from an older version as none and clears it', async () => {
    const { storage, settings, setSetting } = fakeStorage({ outfit: UNKNOWN, until: UNTIL });
    await expect(readOutfitOverride(storage, vi.fn())).resolves.toBeNull();
    expect(setSetting).toHaveBeenCalledWith('outfitOverride', null);
    expect(settings.outfitOverride).toBeNull();
  });

  it('reads no pick as none without writing', async () => {
    const { storage, setSetting } = fakeStorage(undefined);
    await expect(readOutfitOverride(storage, vi.fn())).resolves.toBeNull();
    expect(setSetting).not.toHaveBeenCalled();
  });

  it('still reads none when clearing the stale pick fails', async () => {
    const { storage, setSetting } = fakeStorage({ outfit: UNKNOWN, until: UNTIL });
    const failure = new Error('storage is busy');
    setSetting.mockRejectedValue(failure);
    const onError = vi.fn();
    await expect(readOutfitOverride(storage, onError)).resolves.toBeNull();
    expect(onError).toHaveBeenCalledWith(failure);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SettingKey } from '../contracts';
import { SETTINGS_CHANGED_EVENT } from '../contracts';
import { claimSettingsChanges } from './settings-events';

/** Dispatches like a sending area does; `true` when somebody claimed the event. */
const announce = (key: SettingKey): boolean =>
  !window.dispatchEvent(
    new CustomEvent(SETTINGS_CHANGED_EVENT, { detail: { key }, cancelable: true }),
  );

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
});

describe('claimSettingsChanges', () => {
  it('claims the keys it handles and runs only their handler', () => {
    const outfitOverride = vi.fn();
    const notificationPrefs = vi.fn();
    stops.push(claimSettingsChanges(window, { outfitOverride, notificationPrefs }));

    expect(announce('outfitOverride')).toBe(true);
    expect(outfitOverride).toHaveBeenCalledTimes(1);
    expect(notificationPrefs).not.toHaveBeenCalled();

    expect(announce('notificationPrefs')).toBe(true);
    expect(notificationPrefs).toHaveBeenCalledTimes(1);
    expect(outfitOverride).toHaveBeenCalledTimes(1);
  });

  it('leaves other keys unclaimed, so the sender applies its fallback', () => {
    const outfitOverride = vi.fn();
    stops.push(claimSettingsChanges(window, { outfitOverride }));

    expect(announce('notificationPrefs')).toBe(false);
    expect(announce('onboardingDone')).toBe(false);
    expect(outfitOverride).not.toHaveBeenCalled();
  });

  it('stops claiming once stopped', () => {
    const outfitOverride = vi.fn();
    const stop = claimSettingsChanges(window, { outfitOverride });
    stop();

    expect(announce('outfitOverride')).toBe(false);
    expect(outfitOverride).not.toHaveBeenCalled();
  });
});

import { expect, test } from '@playwright/test';

const KEYS_HELD_BY_MAIN = ['outfitOverride', 'notificationPrefs'] as const;
const OTHER_KEYS = ['onboardingDone', 'installSeed', 'debugClock'] as const;

// ARCHITECTURE §5.1: main.ts claims SETTINGS_CHANGED_EVENT for the settings it holds in memory and
// applies them; every other key stays unclaimed, so the sending area applies its own fallback.
test.describe('settings changed event', () => {
  test('main.ts claims and applies outfitOverride and notificationPrefs only', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.clock.install({ time: new Date('2026-12-04T19:00:00') });
    await page.goto('./');
    const stage = page.getByTestId('stage');
    await expect(stage).toHaveAttribute('data-scene', /\S/);
    const outfit = (await stage.getAttribute('data-outfit')) ?? '';
    expect(outfit).not.toBe('');

    // With timers paused the 1 s tick cannot refresh the stage hooks; only a claimed event can.
    await page.clock.pauseAt(new Date('2026-12-04T19:01:00'));
    for (const key of KEYS_HELD_BY_MAIN) {
      await stage.evaluate((node) => {
        node.dataset.outfit = 'stale';
      });
      const claimed = await page.evaluate(
        (settingKey) =>
          !window.dispatchEvent(
            new CustomEvent('sr:settings-changed', {
              detail: { key: settingKey },
              cancelable: true,
            }),
          ),
        key,
      );
      expect(claimed, `${key} claimed`).toBe(true);
      await expect(stage, `${key} applied`).toHaveAttribute('data-outfit', outfit);
    }

    const unclaimed = await page.evaluate(
      (keys) =>
        keys.filter(
          (key) =>
            !window.dispatchEvent(
              new CustomEvent('sr:settings-changed', { detail: { key }, cancelable: true }),
            ),
        ),
      [...OTHER_KEYS],
    );
    expect(unclaimed, 'claimed keys that main.ts does not hold').toEqual([]);
    expect(errors).toEqual([]);
  });
});

/**
 * Settings in the web preview (owner: session 06): PROJECT AC10.2, AC2.8 and the settings-changed
 * convention of ARCHITECTURE §5.1 (formerly settings-changed.spec.ts). Onboarding (AC10.1) runs only
 * on Android and is covered by the device checklist.
 */
import type { Locator, Page } from '@playwright/test';
import { NOTIFICATION_CATEGORIES, TEST_IDS } from '../../src/contracts/index.ts';
import { DAY, local, openApp, stage } from './support/app';
import { expect, test } from './support/fixtures';
import { AREA_HOOKS } from './support/hooks';

async function openSettings(page: Page): Promise<Locator> {
  await page.getByTestId(TEST_IDS.settingsButton).click();
  const settings = page.getByTestId(TEST_IDS.settings);
  await expect(settings).toBeVisible();
  return settings;
}

test.describe('settings (AC10.2)', () => {
  test('E-SET-01 Settings opens from the toolbar and leads to the sleep diary', async ({
    page,
  }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    const settings = await openSettings(page);
    await settings.getByTestId(AREA_HOOKS.openDiary).click();
    await expect(page.getByTestId(TEST_IDS.diary)).toBeVisible();
    await expect(settings).toBeHidden();
  });

  test('E-SET-02 a switch per category, a test notification, reset outfit, about and version', async ({
    page,
  }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    const settings = await openSettings(page);
    for (const category of NOTIFICATION_CATEGORIES) {
      const toggle = settings.getByTestId(AREA_HOOKS.notify(category));
      await expect(toggle, category).toBeVisible();
      await expect(toggle, category).toHaveAttribute('role', 'switch');
      await expect(toggle, category).toHaveAccessibleName(/\S/);
      await expect(toggle, `${category} is on by default`).toBeChecked();
    }
    await expect(settings.getByTestId(AREA_HOOKS.notificationStatus)).not.toBeEmpty();
    await expect(settings.getByTestId(AREA_HOOKS.usageStatus)).not.toBeEmpty();
    await expect(settings.getByTestId(AREA_HOOKS.resetOutfit)).toBeVisible();
    await expect(settings.getByTestId(AREA_HOOKS.appVersion)).toHaveText(/^v\d+\.\d+\.\d+/);

    await settings.getByTestId(AREA_HOOKS.testNotification).click();
    await expect(page.getByTestId(TEST_IDS.toast).first()).toBeVisible();
  });

  test('E-SET-03 "Reset outfit" returns to Auto (follow time)', async ({ page }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    await page.getByTestId(TEST_IDS.wardrobeButton).click();
    await page.getByTestId('outfit-beach').click();
    await expect(stage(page)).toHaveAttribute('data-outfit', 'beach');
    const settings = await openSettings(page);
    await settings.getByTestId(AREA_HOOKS.resetOutfit).click();
    await expect(stage(page)).toHaveAttribute('data-outfit', 'hoodie');
  });

  test('E-SET-04 switches survive a reload', async ({ page }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    let settings = await openSettings(page);
    await settings.getByTestId(AREA_HOOKS.notify('lunch')).setChecked(false);
    await page.reload();
    settings = await openSettings(page);
    await expect(settings.getByTestId(AREA_HOOKS.notify('lunch'))).not.toBeChecked();
    await expect(settings.getByTestId(AREA_HOOKS.notify('morning'))).toBeChecked();
  });

  test('E-SET-05 main.ts claims and applies outfitOverride and notificationPrefs only', async ({
    page,
  }) => {
    // ARCHITECTURE §5.1: main.ts claims SETTINGS_CHANGED_EVENT for the settings it holds in memory
    // and applies them; every other key stays unclaimed, so the sending area applies its fallback.
    await page.clock.install({ time: local(`${DAY}T19:00:00`) });
    await openApp(page);
    const outfit = (await stage(page).getAttribute('data-outfit')) ?? '';
    expect(outfit).not.toBe('');

    // With timers paused the 1 s tick cannot refresh the stage hooks; only a claimed event can.
    await page.clock.pauseAt(local(`${DAY}T19:01:00`));
    for (const key of ['outfitOverride', 'notificationPrefs'] as const) {
      await stage(page).evaluate((node) => {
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
      await expect(stage(page), `${key} applied`).toHaveAttribute('data-outfit', outfit);
    }
    const claimedOthers = await page.evaluate(
      (keys) =>
        keys.filter(
          (key) =>
            !window.dispatchEvent(
              new CustomEvent('sr:settings-changed', { detail: { key }, cancelable: true }),
            ),
        ),
      ['onboardingDone', 'installSeed', 'debugClock'],
    );
    expect(claimedOthers, 'claimed keys that main.ts does not hold').toEqual([]);
  });
});

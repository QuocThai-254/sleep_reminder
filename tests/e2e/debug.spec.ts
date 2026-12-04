/**
 * Debug panel of the web preview (owner: session 06): PROJECT AC8.2, ARCHITECTURE §5.1.
 * Uses the panel's own hooks (support/hooks.ts, DEBUG_HOOKS). Notification and diary tools of the
 * panel are tested in notifications.spec.ts (E-NTF-04, E-NTF-08) and diary.spec.ts (E-DIA-06).
 */
import type { Locator, Page } from '@playwright/test';
import { SCENE_IDS, TEST_IDS } from '../../src/contracts/index.ts';
import { DAY, SEED, appUrl, expectScene, local, openApp, stage } from './support/app';
import { expect, knownDefect, test } from './support/fixtures';
import { openDebugPanel as openPanel } from './support/debug';
import { DEBUG_HOOKS } from './support/hooks';
import { putSettings } from './support/storage';

const panel = (page: Page): Locator => page.getByTestId(TEST_IDS.debugPanel);

const stageClock = (page: Page): Locator => stage(page).locator('time').first();

/** Minutes after midnight shown by the stage clock. */
async function clockMinutes(page: Page): Promise<number> {
  const text = (await stageClock(page).textContent()) ?? '';
  const match = /(\d{1,2}):(\d{2})/.exec(text);
  if (!match) throw new Error(`No HH:MM on the stage clock: "${text}"`);
  return Number(match[1]) * 60 + Number(match[2]);
}

test.describe('debug panel (AC8.2)', () => {
  test('E-DBG-01 the panel appears only with ?debug=1', async ({ page }) => {
    await openApp(page);
    await expect(panel(page)).toHaveCount(0);
    await openApp(page, { debug: true });
    await expect(panel(page)).toBeVisible();
  });

  test('E-DBG-02 the panel jumps to every scene', async ({ page }) => {
    await openApp(page, { at: `${DAY}T12:00` });
    const root = await openPanel(page);
    for (const scene of SCENE_IDS) {
      await root.locator(DEBUG_HOOKS.sceneJump(scene)).click();
      await expectScene(page, scene);
      await expect(root.locator(DEBUG_HOOKS.sceneJump(scene))).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    }
  });

  test('E-DBG-03 the speed buttons change how fast the clock runs', async ({ page }) => {
    await openApp(page, { at: `${DAY}T09:00` });
    const root = await openPanel(page);
    await root.locator(DEBUG_HOOKS.speed(600)).click();
    const fast = await clockMinutes(page);
    await page.waitForTimeout(3_000); // 30 virtual minutes at ×600
    expect((await clockMinutes(page)) - fast, 'minutes in 3 s at ×600').toBeGreaterThanOrEqual(15);

    await root.locator(DEBUG_HOOKS.speed(1)).click();
    const slow = await clockMinutes(page);
    await page.waitForTimeout(2_000);
    expect((await clockMinutes(page)) - slow, 'minutes in 2 s at ×1').toBeLessThanOrEqual(1);
  });

  test('E-DBG-04 "Now" returns to the device time', async ({ page }) => {
    await page.clock.install({ time: local(`${DAY}T15:00:00`) });
    await openApp(page, { at: `${DAY}T19:30` });
    await expectScene(page, 'evening');
    const root = await openPanel(page);
    await root.locator(DEBUG_HOOKS.action('now')).click();
    await expectScene(page, 'afternoon');
  });

  test('E-DBG-05 the panel travels to any local date and time', async ({ page }) => {
    await openApp(page, { at: `${DAY}T12:00` });
    const root = await openPanel(page);
    const input = root.getByTestId(DEBUG_HOOKS.dateTime);
    await input.fill('2026-12-24T22:15');
    await input.press('Enter');
    await expectScene(page, 'night-chill');
    await expect(stageClock(page)).toHaveText(/22:1[56]/);
  });

  test('E-DBG-06 "Reset local data" (two taps) clears settings and the outfit choice', async ({
    page,
  }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    await page.getByTestId(TEST_IDS.wardrobeButton).click();
    await page.getByTestId('outfit-beach').click();
    await expect(stage(page)).toHaveAttribute('data-outfit', 'beach');
    const root = await openPanel(page, 'app');
    const reset = root.locator(DEBUG_HOOKS.action('reset'));
    await reset.click();
    await expect(stage(page), 'the first tap only arms the button').toHaveAttribute(
      'data-outfit',
      'beach',
    );
    await reset.click(); // erases the local data and reloads the page
    await expect(stage(page)).toHaveAttribute('data-outfit', 'hoodie');
  });

  test('E-DBG-07 a jump made in the panel survives a reload', async ({ page }) => {
    await page.clock.install({ time: local(`${DAY}T09:00:00`) });
    await openApp(page, { debug: true });
    await expectScene(page, 'morning');
    const root = await openPanel(page);
    await root.locator(DEBUG_HOOKS.sceneJump('evening')).click();
    await expectScene(page, 'evening');
    await page.reload();
    await expectScene(page, 'evening'); // the saved debug clock (ARCHITECTURE §4)
  });

  test('E-DBG-08 the panel shows the seed of the page', async ({ page }) => {
    await page.goto(appUrl({ at: `${DAY}T09:30`, seed: SEED }));
    const root = await openPanel(page, 'app');
    await expect(root.getByTestId(DEBUG_HOOKS.seed)).toHaveValue(SEED);
  });

  test('E-DBG-09 an unreadable saved debug clock is ignored', async ({ page }) => {
    knownDefect('QA-012', '01, main.ts: a debugClock offset that is not a number stops the start.');
    await openApp(page, { at: `${DAY}T09:30` });
    await putSettings(page, { debugClock: { offsetMs: 'x', speed: 1 } });
    await page.goto(appUrl({ at: `${DAY}T19:30` }));
    await expectScene(page, 'evening');
    await expect(panel(page)).toBeVisible();
  });
});

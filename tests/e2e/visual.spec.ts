/**
 * Screenshots for visual review (owner: session 06). Not a pass/fail gate: runs only when
 * `QA_SHOTS_DIR` names a folder outside the repository (AGENTS.md §5), for example
 *   QA_SHOTS_DIR=<session files>/shots/<sha7> npx playwright test visual --workers=1
 * Every scene on three phones, every outfit in the stand pose, the sheets, the bubble and a toast (the last
 * set on an English and on a Vietnamese device).
 */
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { OUTFIT_IDS, TEST_IDS } from '../../src/contracts/index.ts';
import { DAY, SCENE_TIMES, appUrl, openApp, stage } from './support/app';
import { expect, test } from './support/fixtures';
import { Gestures, requireZonePoint } from './support/gestures';

const DIR = process.env.QA_SHOTS_DIR ?? '';
const shot = (page: Page, name: string): Promise<Buffer> =>
  page.screenshot({ path: join(DIR, `${name}.png`), animations: 'allow' });

test.describe('visual capture', () => {
  test.skip(DIR === '', 'Set QA_SHOTS_DIR to a folder outside the repository.');

  for (const size of [
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 412, height: 915 },
  ]) {
    test(`V-01 every scene at ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const { time, scene } of SCENE_TIMES) {
        await page.goto(appUrl({ at: `${DAY}T${time}` }));
        await expect(stage(page)).toHaveAttribute('data-scene', scene);
        await page.waitForTimeout(900);
        await shot(page, `scene-${size.width}x${size.height}-${time.replace(':', '')}-${scene}`);
      }
    });
  }

  test('V-02 every outfit in the stand pose', async ({ page }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    for (const outfit of OUTFIT_IDS) {
      await page.getByTestId(TEST_IDS.wardrobeButton).click();
      await page.getByTestId(`outfit-${outfit}`).click();
      await expect(stage(page)).toHaveAttribute('data-outfit', outfit);
      await page.waitForTimeout(600);
      await shot(page, `outfit-${outfit}`);
    }
  });

  for (const locale of ['en-US', 'vi-VN'] as const) {
    test.describe(locale, () => {
      test.use({ locale }); // the UI language follows the device (F12)
      const lang = locale.slice(0, 2);

      test(`V-03 sheets, bubble and toast (${locale})`, async ({ page }) => {
        await openApp(page, { at: `${DAY}T22:30` });
        const gestures = await Gestures.attach(page);
        await gestures.tap(await requireZonePoint(page, 'body'));
        await page.evaluate(() => {
          window.dispatchEvent(
            new CustomEvent('sr:notify', {
              detail: {
                title: 'Sleep Reminder',
                body: 'Chào vợ iu buổi sáng, dậy thui nè, anh hun cái hehe',
                category: 'morning',
              },
            }),
          );
        });
        await page.waitForTimeout(600);
        await shot(page, `bubble-and-toast-${lang}`);
        for (const [button, name] of [
          [TEST_IDS.wardrobeButton, 'wardrobe'],
          [TEST_IDS.settingsButton, 'settings'],
        ] as const) {
          await page.getByTestId(button).click();
          await page.waitForTimeout(400);
          await shot(page, `sheet-${name}-${lang}`);
          await page.keyboard.press('Escape');
        }
        await openApp(page, { debug: true });
        await shot(page, `debug-panel-${lang}`);
      });
    });
  }
});

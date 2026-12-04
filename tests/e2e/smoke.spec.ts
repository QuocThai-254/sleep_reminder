/**
 * Smoke tests (owner: session 06): the app starts and reacts. Every test of the suite is also guarded
 * against external requests, CSP violations and errors (support/fixtures.ts).
 */
import { DAY, FIXED_LINES, bubble, character, openApp, stage } from './support/app';
import { expect, test } from './support/fixtures';
import { Gestures, requireZonePoint } from './support/gestures';

test.describe('smoke', () => {
  test('E-SMK-01 loads and renders the scene of the current time', async ({ page }) => {
    await openApp(page);
    await expect(stage(page)).toHaveAttribute(
      'data-scene',
      /^(sleep|wake-up|morning|lunch|afternoon|evening|night-chill)$/,
    );
    await expect(character(page)).toBeVisible();
    const offset = await page.evaluate(() => new Date(Date.UTC(2026, 11, 4)).getTimezoneOffset());
    expect(offset, 'tests run in the phone time zone (UTC+07:00)').toBe(-420);
  });

  test('E-SMK-02 tapping the character in the evening shows the owner line', async ({ page }) => {
    await openApp(page, { at: `${DAY}T19:00` });
    await expect(stage(page)).toHaveAttribute('data-scene', 'evening');
    await expect(stage(page)).toHaveAttribute('data-location', 'night-food-street');

    const gestures = await Gestures.attach(page);
    await gestures.tap(await requireZonePoint(page, 'body'));
    await expect(bubble(page)).toBeVisible();
    await expect(bubble(page)).toHaveText(FIXED_LINES.evening);
  });
});

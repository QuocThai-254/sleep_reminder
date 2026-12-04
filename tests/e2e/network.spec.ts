/**
 * Local only (owner: session 06): PROJECT §6 (no network requests, data on the device) and
 * ARCHITECTURE §10 (CSP). Every test of the suite is also guarded by support/fixtures.ts; this spec
 * drives a full tour of the app so the guard sees every screen.
 */
import { TEST_IDS } from '../../src/contracts/index.ts';
import { DAY, SCENE_TIMES, appUrl, expectScene, openApp } from './support/app';
import { expect, test } from './support/fixtures';
import { Gestures, touchableZones } from './support/gestures';

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
  "connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'";

test.describe('local only (PROJECT §6, ARCHITECTURE §10)', () => {
  test('E-NET-01 a tour of every screen sends nothing off the machine', async ({ page }) => {
    test.slow(); // every scene with its painting, the sheets and a notification
    const requests: string[] = [];
    page.on('request', (request) => requests.push(new URL(request.url()).host));
    await openApp(page, { debug: true });
    const gestures = await Gestures.attach(page);
    for (const { time, scene } of SCENE_TIMES) {
      await page.goto(appUrl({ at: `${DAY}T${time}` }));
      await expectScene(page, scene);
      for (const { point } of await touchableZones(page)) await gestures.tap(point);
    }
    // Outfit picks show only in the stand pose (ADR-018; the tour ends in a special pose).
    await page.goto(appUrl({ at: `${DAY}T09:30` }));
    await expectScene(page, 'morning');
    await page.getByTestId(TEST_IDS.wardrobeButton).click();
    await page.getByTestId('outfit-beach').click();
    await expect(page.getByTestId(TEST_IDS.stage)).toHaveAttribute('data-outfit', 'beach');
    await page.getByTestId(TEST_IDS.settingsButton).click();
    await page
      .getByTestId(TEST_IDS.settings)
      .getByRole('button', { name: /sleep diary/i })
      .click();
    await expect(page.getByTestId(TEST_IDS.diary)).toBeVisible();
    await page.keyboard.press('Escape');
    await page.waitForLoadState('networkidle');
    expect(new Set(requests), 'hosts contacted').toEqual(new Set([new URL(page.url()).host]));
  });

  test('E-NET-02 the page declares the CSP of ARCHITECTURE §10', async ({ page }) => {
    await openApp(page);
    const policy = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    expect(policy?.replace(/\s+/g, ' ').trim()).toBe(CSP);
  });

  test('E-NET-03 every screen works with the internet cut off', async ({ page, context }) => {
    // Only the local preview server answers (it stands for the files inside the APK).
    await context.route(/^(https?|wss?):\/\/(?!(127\.0\.0\.1|localhost)[:/])/, (route) =>
      route.abort('internetdisconnected'),
    );
    await openApp(page, { at: `${DAY}T19:30` });
    const gestures = await Gestures.attach(page);
    for (const { point } of await touchableZones(page)) await gestures.tap(point);
    await expect(page.getByTestId(TEST_IDS.bubble)).toBeVisible();
    await page.getByTestId(TEST_IDS.wardrobeButton).click();
    await page.getByTestId('outfit-beach').click();
    await expect(page.getByTestId(TEST_IDS.stage)).toHaveAttribute('data-outfit', 'beach');
    await page.getByTestId(TEST_IDS.settingsButton).click();
    await expect(page.getByTestId(TEST_IDS.settings)).toBeVisible();
  });
});

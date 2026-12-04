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

  test('E-SMK-03 the favicon, the home-screen icon and the manifest icons are PNGs of their size', async ({
    page,
  }) => {
    await openApp(page);
    const icons = await page.evaluate(async () => {
      const found: { what: string; url: string; sizes: string | null }[] = [];
      for (const link of document.querySelectorAll<HTMLLinkElement>(
        'link[rel~="icon"], link[rel="apple-touch-icon"]',
      )) {
        found.push({
          what: `<link rel="${link.rel}">`,
          url: link.href,
          sizes: link.sizes.value || null,
        });
      }
      const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
      if (manifest) {
        const parsed = (await (await fetch(manifest.href)).json()) as {
          icons?: { src: string; sizes?: string; purpose?: string }[];
        };
        for (const icon of parsed.icons ?? []) {
          found.push({
            what: `manifest icon (${icon.purpose ?? 'any'})`,
            url: new URL(icon.src, manifest.href).href,
            sizes: icon.sizes ?? null,
          });
        }
      }
      return found;
    });
    const kinds = icons.map(({ what }) => what);
    expect(kinds, 'a favicon').toContain('<link rel="icon">');
    expect(kinds, 'a home-screen icon').toContain('<link rel="apple-touch-icon">');
    expect(
      kinds.filter((what) => what.startsWith('manifest')).length,
      'manifest icons',
    ).toBeGreaterThan(0);
    for (const { what, url, sizes } of icons) {
      const response = await page.request.get(url);
      expect(response.status(), `${what} ${url}`).toBe(200);
      expect(response.headers()['content-type'], `${what}: content type`).toMatch(/^image\/png\b/);
      const body = await response.body();
      expect(body.subarray(0, 8).toString('hex'), `${what}: PNG signature`).toBe(
        '89504e470d0a1a0a',
      );
      if (sizes) {
        const [width, height] = sizes.split('x').map(Number);
        expect([body.readUInt32BE(16), body.readUInt32BE(20)], `${what}: size ${sizes}`).toEqual([
          width,
          height,
        ]);
      }
    }
  });
});

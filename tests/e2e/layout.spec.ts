/**
 * Layout (owner: session 06): PROJECT AC6.3 and the owner decision of 2026-12-04 that the stage fills
 * portrait phones edge to edge (no bars); wider screens show a centred, full-height 9:16 column.
 * Includes the former stage-geometry.spec.ts written by session 01.
 */
import type { Page } from '@playwright/test';
import { TEST_IDS } from '../../src/contracts/index.ts';
import {
  DAY,
  FIXED_LINES,
  SCENE_TIMES,
  appUrl,
  bubble,
  character,
  openApp,
  stage,
} from './support/app';
import { expect, test } from './support/fixtures';
import { Gestures, requireZonePoint } from './support/gestures';
import { SCENE_HOOKS } from './support/hooks';
import { distinctImages } from './support/motion';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function box(page: Page, testId: string): Promise<Box> {
  const locator = page.getByTestId(testId).first();
  // Bubbles, toasts and sheets animate in: wait until two reads 100 ms apart agree.
  let previous = await locator.boundingBox();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(100);
    const current = await locator.boundingBox();
    if (current && previous && JSON.stringify(current) === JSON.stringify(previous)) return current;
    previous = current;
  }
  if (!previous) throw new Error(`${testId} is not rendered.`);
  return previous;
}

/**
 * The box of the scene clock: the `scene-clock` `<time>`'s own box, which 03 sizes to the painted clock
 * face (its text is clipped away, the box stays). A 1 × 1 px visually hidden mirror counts through its
 * container when that is clock-sized; `null` when there is nothing to measure.
 */
async function clockBox(page: Page): Promise<Box | null> {
  const time = stage(page).getByTestId(SCENE_HOOKS.sceneClock).or(stage(page).locator('time'));
  if ((await time.count()) === 0) return null;
  return time.first().evaluate((element) => {
    const asBox = (rect: DOMRect): { x: number; y: number; width: number; height: number } => ({
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    });
    const own = element.getBoundingClientRect();
    if (own.width * own.height > 1) return asBox(own);
    const parent = element.parentElement?.getBoundingClientRect();
    const area = parent ? parent.width * parent.height : 0;
    return parent && area > 1 && area < 0.25 * innerWidth * innerHeight ? asBox(parent) : null;
  });
}

/** Fails when `inner` sticks out of `outer` by more than half a pixel. */
function expectInside(inner: Box, outer: Box, what: string): void {
  expect(inner.x, `${what}: left edge`).toBeGreaterThanOrEqual(outer.x - 0.5);
  expect(inner.y, `${what}: top edge`).toBeGreaterThanOrEqual(outer.y - 0.5);
  expect(inner.x + inner.width, `${what}: right edge`).toBeLessThanOrEqual(
    outer.x + outer.width + 0.5,
  );
  expect(inner.y + inner.height, `${what}: bottom edge`).toBeLessThanOrEqual(
    outer.y + outer.height + 0.5,
  );
}

/** Document scroll size and every toolbar button, the debug panel and the clock inside the screen. */
async function expectNoOverflow(page: Page, width: number, height: number): Promise<void> {
  const scroll = await page.evaluate(() => {
    const root = document.scrollingElement ?? document.documentElement;
    return { width: root.scrollWidth, height: root.scrollHeight };
  });
  expect(scroll, 'the document never scrolls').toEqual({ width, height });
  const screen: Box = { x: 0, y: 0, width, height };
  const toolbar = page.getByRole('navigation', { name: 'Actions' }).getByRole('button');
  for (const button of await toolbar.all()) {
    const found = await button.boundingBox();
    if (found)
      expectInside(found, screen, `toolbar button ${await button.getAttribute('aria-label')}`);
  }
  const clock = await clockBox(page);
  if (clock) expectInside(clock, screen, 'scene clock');
  const panel = page.getByTestId(TEST_IDS.debugPanel);
  if (await panel.isVisible())
    expectInside(await box(page, TEST_IDS.debugPanel), screen, 'debug panel');
}

const PHONES = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
] as const;

for (const size of PHONES) {
  test.describe(`phone ${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test('E-LAY-01 the stage fills the screen edge to edge, without bars', async ({ page }) => {
      await openApp(page);
      const found = await box(page, TEST_IDS.stage);
      expect(found.x).toBeCloseTo(0, 0);
      expect(found.y).toBeCloseTo(0, 0);
      expect(found.width).toBeCloseTo(size.width, 0);
      expect(found.height).toBeCloseTo(size.height, 0);
    });

    test('E-LAY-02 nothing overflows the screen in any scene', async ({ page }) => {
      test.slow(); // every scene loads its painting; slow under the full parallel run
      for (const { time, scene } of SCENE_TIMES) {
        await test.step(scene, async () => {
          await page.goto(appUrl({ at: `${DAY}T${time}` }));
          await expect(stage(page)).toHaveAttribute('data-scene', scene);
          await expectNoOverflow(page, size.width, size.height);
          const figure = await character(page).boundingBox();
          if (!figure) throw new Error('No character box.');
          expect(figure.x + figure.width / 2, 'character centred horizontally').toBeCloseTo(
            size.width / 2,
            -1,
          );
          // The figure may not be cut by the left, right or bottom screen edge.
          const zones = await character(page)
            .locator('[data-zone]')
            .evaluateAll((elements) =>
              elements
                .map((element) => element.getBoundingClientRect())
                .filter((rect) => rect.width > 0 && rect.height > 0)
                .map((rect) => ({ x: rect.x, y: rect.y, width: rect.width, height: rect.height })),
            );
          for (const zone of zones) {
            expectInside(zone, { x: 0, y: 0, width: size.width, height: size.height }, 'hit zone');
          }
        });
      }
    });

    test('E-LAY-03 the longest line and a long notification fit on the screen', async ({
      page,
    }) => {
      await openApp(page, { at: `${DAY}T22:30` });
      const gestures = await Gestures.attach(page);
      await gestures.tap(await requireZonePoint(page, 'body'));
      await expect(bubble(page)).toHaveText(FIXED_LINES['night-chill']);
      const screen: Box = { x: 0, y: 0, width: size.width, height: size.height };
      expectInside(await box(page, TEST_IDS.bubble), screen, 'speech bubble');

      const body =
        'Vợ bi xinh iu nhớ lâu lâu nghỉ tay xíu nha, anh nhớ vợ lausmmm iu em nhứt chên đời';
      await page.evaluate((text) => {
        window.dispatchEvent(
          new CustomEvent('sr:notify', {
            detail: { title: 'Sleep Reminder', body: text, category: 'afternoon' },
          }),
        );
      }, body);
      const toast = page.getByTestId(TEST_IDS.toast).first();
      await expect(toast).toContainText(body);
      expectInside(await box(page, TEST_IDS.toast), screen, 'toast');
      const clipped = await toast.evaluate(
        (element) => element.scrollWidth > element.clientWidth + 1,
      );
      expect(clipped, 'toast text is clipped').toBe(false);
    });
  });
}

test.describe('small and large phones (AC6.3: 320–480 px wide)', () => {
  for (const size of [
    { width: 320, height: 640 },
    { width: 480, height: 854 },
  ]) {
    test(`E-LAY-04 ${size.width}x${size.height} has no overflow and no bars`, async ({ page }) => {
      await page.setViewportSize(size);
      await openApp(page, { at: `${DAY}T12:00` });
      await expectNoOverflow(page, size.width, size.height);
      const found = await box(page, TEST_IDS.stage);
      expect(found.x).toBeCloseTo(0, 0);
      expect(found.y).toBeCloseTo(0, 0);
      expect(found.width).toBeCloseTo(size.width, 0);
      expect(found.height).toBeCloseTo(size.height, 0);
    });
  }
});

test.describe('wider screens (AC6.3)', () => {
  test.use({ isMobile: false, hasTouch: false });
  for (const size of [
    { width: 1280, height: 800 },
    { width: 768, height: 1024 },
  ]) {
    test(`E-LAY-05 ${size.width}x${size.height} shows a centred full-height 9:16 column`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await openApp(page);
      const found = await box(page, TEST_IDS.stage);
      const width = (size.height * 9) / 16;
      expect(found.y).toBeCloseTo(0, 0);
      expect(found.height).toBeCloseTo(size.height, 0);
      expect(found.width).toBeCloseTo(width, 0);
      expect(found.x).toBeCloseTo((size.width - width) / 2, 0);
      await expectNoOverflow(page, size.width, size.height);
    });
  }
});

test.describe('safe areas (AC6.3)', () => {
  test('E-LAY-06 controls and texts keep clear of a notch and the gesture bar', async ({
    page,
  }) => {
    const insets = { top: 48, bottom: 34, left: 0, right: 0 };
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
    await openApp(page, { at: `${DAY}T22:30` });
    const { width, height } = page.viewportSize() ?? { width: 390, height: 844 };
    const safe: Box = {
      x: insets.left,
      y: insets.top,
      width: width - insets.left - insets.right,
      height: height - insets.top - insets.bottom,
    };
    for (const button of await page
      .getByRole('navigation', { name: 'Actions' })
      .getByRole('button')
      .all()) {
      const found = await button.boundingBox();
      if (found)
        expectInside(found, safe, `toolbar button ${await button.getAttribute('aria-label')}`);
    }
    const clock = await clockBox(page);
    if (clock) expectInside(clock, safe, 'scene clock');

    const gestures = await Gestures.attach(page);
    await gestures.tap(await requireZonePoint(page, 'body'));
    expectInside(await box(page, TEST_IDS.bubble), safe, 'speech bubble');
    await page.evaluate(() => {
      window.dispatchEvent(
        new CustomEvent('sr:notify', {
          detail: {
            title: 'Sleep Reminder',
            body: 'Bé bi cưng iu của anh ơi đặt đồ ăn nè',
            category: 'lunch',
          },
        }),
      );
    });
    expectInside(await box(page, TEST_IDS.toast), safe, 'toast');
    await page.getByTestId(TEST_IDS.wardrobeButton).click();
    const close = page.getByTestId(TEST_IDS.wardrobe).getByRole('button', { name: /close/i });
    const closeBox = await close.boundingBox();
    if (!closeBox) throw new Error('No close button.');
    expectInside(closeBox, safe, 'wardrobe close button');
    const last = page.getByTestId(TEST_IDS.wardrobe).locator('[data-testid^="outfit-"]').last();
    await last.scrollIntoViewIfNeeded();
    const lastBox = await last.boundingBox();
    if (!lastBox) throw new Error('No last outfit.');
    expectInside(lastBox, safe, 'last wardrobe item');
  });
});

test.describe('sheets on a small phone', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test('E-LAY-08 the speech bubble never paints over an open sheet', async ({ page }) => {
    // Regression guard for QA-005 (fixed in 282f56d).
    await openApp(page, { at: `${DAY}T22:30` });
    const gestures = await Gestures.attach(page);
    await gestures.tap(await requireZonePoint(page, 'body'));
    await expect(bubble(page)).toBeVisible();
    await page.getByTestId(TEST_IDS.wardrobeButton).click();
    // The opaque panel of the sheet: behind the translucent backdrop the bubble may stay visible.
    const panel = page.getByTestId(TEST_IDS.wardrobe).locator(':scope > section');
    await box(page, TEST_IDS.wardrobe); // wait until the sheet has settled
    const withBubble = (await panel.screenshot()).toString('base64');
    await bubble(page).evaluate((element) => {
      element.style.visibility = 'hidden';
    });
    const withoutBubble = (await panel.screenshot()).toString('base64');
    // The same panel with and without the bubble: it is hidden or painted below the sheet.
    expect(await distinctImages(page, [withBubble, withoutBubble], 0.002)).toEqual([[0, 1]]);
  });

  test('E-LAY-07 the wardrobe and settings fit and scroll inside themselves', async ({ page }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    const screen: Box = { x: 0, y: 0, width: 360, height: 800 };
    for (const [button, sheetId] of [
      [TEST_IDS.wardrobeButton, TEST_IDS.wardrobe],
      [TEST_IDS.settingsButton, TEST_IDS.settings],
    ] as const) {
      await page.getByTestId(button).click();
      const sheet = page.getByTestId(sheetId);
      await expect(sheet).toBeVisible();
      expectInside(await box(page, sheetId), screen, sheetId);
      const items = sheet.getByRole('button');
      const last = items.last();
      await last.scrollIntoViewIfNeeded();
      const found = await last.boundingBox();
      if (!found) throw new Error(`No last button in ${sheetId}.`);
      expectInside(found, screen, `last button of ${sheetId}`);
      await expectNoOverflow(page, 360, 800);
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
    }
  });
});

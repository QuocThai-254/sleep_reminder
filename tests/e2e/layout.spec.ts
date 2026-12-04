/**
 * Layout (owner: session 06): PROJECT AC6.3 and the owner decision of 2026-12-04 that the stage fills
 * portrait phones edge to edge (no bars); wider screens show a centred, full-height 9:16 column.
 * Includes the former stage-geometry.spec.ts written by session 01.
 */
import type { Locator, Page } from '@playwright/test';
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
import { compareImages } from './support/motion';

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

/** Resolves once every `<img>` and SVG `<image>` inside `scope` has loaded (or failed) and painted. */
async function imagesLoaded(scope: Locator): Promise<void> {
  await scope.evaluate(async (root) => {
    const urls = [
      ...[...root.querySelectorAll('img')].map((img) => img.currentSrc || img.src),
      ...[...root.querySelectorAll('image')].map((image) => image.getAttribute('href') ?? ''),
    ].filter((url) => url !== '');
    await Promise.all(
      urls.map((url) => {
        // Same URL, same cache entry: resolves when the page's own request has finished.
        const probe = new Image();
        probe.src = url;
        return probe.decode().catch(() => undefined);
      }),
    );
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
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

test.describe('sheets and stacking on a small phone', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test('E-LAY-08 the speech bubble never paints over an open sheet', async ({ page }) => {
    // Regression guard for QA-005 (fixed in 282f56d). Only the stacking is under test: the bubble is
    // pinned inside the sheet's opaque panel and kept shown (its place and lifetime do not matter), the
    // panel is measured once it stops changing (thumbnails load on the first open), and a control lifts
    // the bubble on top to prove the screenshots would see it there.
    test.slow();
    const SAME = 0.0005;
    await openApp(page, { at: `${DAY}T22:30` });
    const gestures = await Gestures.attach(page);
    await gestures.tap(await requireZonePoint(page, 'body'));
    await expect(bubble(page)).toBeVisible();
    await page.getByTestId(TEST_IDS.wardrobeButton).click();
    const panel = page.getByTestId(TEST_IDS.wardrobe).locator(':scope > section');
    await box(page, TEST_IDS.wardrobe); // wait until the sheet has settled
    const area = await panel.boundingBox();
    if (!area) throw new Error('The wardrobe panel is not rendered.');
    await bubble(page).evaluate(
      (element, at) => {
        const node = element as HTMLElement;
        const host = (node.offsetParent ?? document.body).getBoundingClientRect();
        node.style.right = 'auto';
        node.style.marginInline = '0';
        node.style.left = `${at.x - host.left}px`;
        node.style.top = `${at.y - host.top}px`;
      },
      { x: area.x + 24, y: area.y + area.height * 0.4 },
    );
    const show = (state: 'hidden' | 'shown' | 'on-top'): Promise<void> =>
      bubble(page).evaluate((element, wanted) => {
        const node = element as HTMLElement;
        node.hidden = false; // its own timer may have hidden it meanwhile
        for (const animation of node.getAnimations()) animation.finish();
        node.style.visibility = wanted === 'hidden' ? 'hidden' : 'visible';
        node.style.zIndex = wanted === 'on-top' ? '2147483647' : '';
      }, state);
    const shot = async (): Promise<string> => (await panel.screenshot()).toString('base64');
    // [panel unchanged by itself, control, bubble shown in its own stacking]
    let ratios = [1, 0, 1];
    for (let attempt = 0; attempt < 5 && ratios[0]! >= SAME; attempt++) {
      await imagesLoaded(panel);
      await show('hidden');
      const before = await shot();
      await show('shown');
      const shown = await shot();
      await show('on-top');
      const onTop = await shot();
      await show('hidden');
      const after = await shot();
      ratios = await compareImages(
        page,
        [before, shown, onTop, after],
        [
          [0, 3],
          [0, 2],
          [0, 1],
        ],
      );
    }
    const [unsettled, control, stacked] = ratios;
    expect(unsettled, 'the panel kept changing by itself').toBeLessThan(SAME);
    expect(control, 'control: the pinned bubble shows when lifted on top').toBeGreaterThan(0.01);
    expect(stacked, 'the bubble paints over the open sheet').toBeLessThan(SAME);
  });

  test('E-LAY-09 a scene layer with any z-index stays below the toolbar', async ({ page }) => {
    // The stage is its own stacking context (shell.css, QA-005 fix), so nothing in the scene can paint
    // over the toolbar or the overlay above it. Today's scene layers use z-index 0–3, so only a layer
    // added for the test shows the guarantee: a full-stage layer with the highest z-index inside the
    // stage must leave the buttons alone; the same layer next to the stage (control) covers them.
    const SAME = 0.0005;
    await openApp(page, { at: `${DAY}T09:30` });
    // The middle of each round button: opaque, clear of the scene showing around the circle.
    const centres = async (): Promise<string[]> => {
      const shots: string[] = [];
      for (const id of [TEST_IDS.wardrobeButton, TEST_IDS.settingsButton]) {
        const found = await page.getByTestId(id).boundingBox();
        if (!found) throw new Error(`${id} is not rendered.`);
        const side = Math.min(found.width, found.height) / 2;
        const clip = {
          x: found.x + (found.width - side) / 2,
          y: found.y + (found.height - side) / 2,
          width: side,
          height: side,
        };
        shots.push((await page.screenshot({ clip })).toString('base64'));
      }
      return shots;
    };
    const layer = (where: 'in-stage' | 'beside-stage' | null): Promise<void> =>
      page.evaluate(
        ({ where: place, stageId }) => {
          document.getElementById('qa-layer')?.remove();
          const stage = document.querySelector(`[data-testid="${stageId}"]`);
          const host = place === 'in-stage' ? stage : stage?.parentElement;
          if (!place || !host) return;
          const node = document.createElement('div');
          node.id = 'qa-layer';
          node.style.cssText =
            'position:absolute;inset:0;z-index:2147483647;background:#f00;pointer-events:none';
          host.append(node);
        },
        { where, stageId: TEST_IDS.stage },
      );
    const plain = await centres();
    await layer('in-stage');
    const inStage = await centres();
    await layer('beside-stage');
    const besideStage = await centres();
    await layer(null);
    const [wardrobe, settings, wardrobeControl, settingsControl] = await compareImages(
      page,
      [...plain, ...inStage, ...besideStage],
      [
        [0, 2],
        [1, 3],
        [0, 4],
        [1, 5],
      ],
    );
    expect(wardrobeControl, 'control: a layer next to the stage covers the button').toBeGreaterThan(
      0.5,
    );
    expect(settingsControl, 'control: a layer next to the stage covers the button').toBeGreaterThan(
      0.5,
    );
    expect(wardrobe, 'a scene layer paints over the wardrobe button').toBeLessThan(SAME);
    expect(settings, 'a scene layer paints over the settings button').toBeLessThan(SAME);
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

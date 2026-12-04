/**
 * Touch interactions end to end (owner: session 06): PROJECT AC4.1–AC4.4 and J5.
 * Gestures are real touch, mouse and pen events (support/gestures.ts).
 */
import type { Page } from '@playwright/test';
import type { ReactionId, ZoneId } from '../../src/contracts/index.ts';
import {
  DAY,
  FIXED_LINES,
  bubble,
  expectSameDocument,
  markDocument,
  openApp,
  stage,
} from './support/app';
import { expect, qaRecord, test } from './support/fixtures';
import { Gestures, requireZonePoint, touchableZones, type Point } from './support/gestures';
import { CHARACTER_HOOKS } from './support/hooks';

const REACTION = CHARACTER_HOOKS.reactionAttribute;
/** AC4.3: asleep, he may only turn over or mumble. */
const ASLEEP: readonly ReactionId[] = ['turn-over', 'sleep-mumble'];

/** In the sleep scene a running reaction must keep him asleep (checked while it plays). */
async function expectStillAsleep(page: Page, what: string): Promise<void> {
  const reaction = await page
    .locator(`[${REACTION}]`)
    .getAttribute(REACTION, { timeout: 2_000 })
    .catch(() => null);
  if (reaction !== null) expect(ASLEEP, `${what}: reaction while asleep`).toContain(reaction);
}

interface ReactionEntry {
  id: string;
  /** `performance.now()` when the attribute appeared and when it went or changed (`null`: running). */
  start: number;
  end: number | null;
}

/** Logs every reaction the character plays, from the `data-reaction` attribute, in the page. */
async function recordReactions(page: Page): Promise<void> {
  await page.evaluate((attribute) => {
    const log: ReactionEntry[] = [];
    (window as unknown as { __qaReactions: ReactionEntry[] }).__qaReactions = log;
    new MutationObserver((records) => {
      const now = performance.now();
      for (const record of records) {
        const value = (record.target as Element).getAttribute(attribute);
        if (value === record.oldValue) continue;
        const running = log.at(-1);
        if (running && running.end === null) running.end = now;
        if (value !== null) log.push({ id: value, start: now, end: null });
      }
    }).observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: [attribute],
      attributeOldValue: true,
    });
  }, REACTION);
}

const reactionLog = (page: Page): Promise<ReactionEntry[]> =>
  page.evaluate(() => (window as unknown as { __qaReactions: ReactionEntry[] }).__qaReactions);
import { characterDisplacement } from './support/motion';

const FIXED_SCENES = [
  { scene: 'evening', time: '19:30' },
  { scene: 'night-chill', time: '22:30' },
  { scene: 'sleep', time: '02:00' },
] as const satisfies readonly { scene: keyof typeof FIXED_LINES; time: string }[];

/** Empties the bubble so the next line can be told apart from the previous one. */
async function resetBubble(page: Page): Promise<void> {
  await bubble(page).evaluate((element) => {
    element.textContent = '';
  });
}

/** Waits (at most 3 s) until a running reaction has settled, so hit points are reliable. */
async function waitUntilStill(page: Page): Promise<void> {
  for (let i = 0; i < 12; i++) {
    if ((await characterDisplacement(page, 150)) < 2) return;
  }
}

async function pointFor(page: Page, zone: ZoneId): Promise<Point> {
  await waitUntilStill(page);
  return requireZonePoint(page, zone);
}

/** Zoom, scroll and text selection of the page. */
async function viewportState(
  page: Page,
): Promise<{ scale: number; scrollX: number; scrollY: number; selection: string }> {
  return page.evaluate(() => ({
    scale: window.visualViewport?.scale ?? 1,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    selection: window.getSelection()?.toString() ?? '',
  }));
}

test.describe('fixed lines (AC4.3, J5)', () => {
  for (const { scene, time } of FIXED_SCENES) {
    test(`E-INT-01 ${scene}: a tap on every visible zone shows the owner line verbatim`, async ({
      page,
    }) => {
      test.slow(); // every zone waits until the character is still: up to 29 s when busy
      await openApp(page, { at: `${DAY}T${time}` });
      await expect(stage(page)).toHaveAttribute('data-scene', scene);
      const gestures = await Gestures.attach(page);
      const zones = await touchableZones(page);
      expect(zones.length, 'touchable zones').toBeGreaterThanOrEqual(3);
      for (const { zone } of zones) {
        await resetBubble(page);
        await gestures.tap(await pointFor(page, zone));
        await expect(bubble(page), `tap on ${zone}`).toBeVisible();
        await expect(bubble(page), `tap on ${zone}`).toHaveText(FIXED_LINES[scene]);
        if (scene === 'sleep') await expectStillAsleep(page, `tap on ${zone}`);
      }
      // AC4.3: in the sleep scene he stays asleep.
      await expect(stage(page)).toHaveAttribute('data-scene', scene);
      if (scene === 'sleep') await expect(stage(page)).toHaveAttribute('data-pose', 'lie-sleep');
    });
  }

  test('E-INT-02 every gesture shows the owner line in the evening, night-chill and sleep', async ({
    page,
  }) => {
    test.slow(); // three scenes × eight gestures
    const gestures = await Gestures.attach(page);
    for (const { scene, time } of FIXED_SCENES) {
      await openApp(page, { at: `${DAY}T${time}` });
      const actions: readonly [string, (point: Point) => Promise<void>][] = [
        ['double tap', (point) => gestures.multiTap(point, 2)],
        ['triple tap', (point) => gestures.multiTap(point, 3)],
        ['long press', (point) => gestures.longPress(point)],
        ['swipe left', (point) => gestures.swipe(point, 'left')],
        ['swipe right', (point) => gestures.swipe(point, 'right')],
        ['swipe up', (point) => gestures.swipe(point, 'up')],
        ['swipe down', (point) => gestures.swipe(point, 'down')],
        ['shake', () => gestures.shake()],
      ];
      for (const [name, act] of actions) {
        await resetBubble(page);
        await act(await pointFor(page, 'body'));
        await expect(bubble(page), `${scene}: ${name}`).toHaveText(FIXED_LINES[scene]);
        if (scene === 'sleep') await expectStillAsleep(page, `${scene}: ${name}`);
      }
      if (scene === 'sleep') await expect(stage(page)).toHaveAttribute('data-pose', 'lie-sleep');
    }
  });
});

test.describe('reactions (AC4.1, AC4.2)', () => {
  test('E-INT-03 a tap on every zone in a daytime scene shows a short Vietnamese line', async ({
    page,
  }) => {
    test.slow(); // every zone waits until the character is still: up to 25 s when busy
    await openApp(page, { at: `${DAY}T09:30` });
    const gestures = await Gestures.attach(page);
    const fixed: readonly string[] = Object.values(FIXED_LINES);
    for (const { zone } of await touchableZones(page)) {
      await resetBubble(page);
      await gestures.tap(await pointFor(page, zone));
      await expect(bubble(page), `tap on ${zone}`).toBeVisible();
      const line = (await bubble(page).textContent())?.trim() ?? '';
      expect(line.length, `line for ${zone}`).toBeGreaterThan(0);
      expect(line.length, `line for ${zone}`).toBeLessThanOrEqual(90);
      expect(fixed, 'reaction lines are not the scene lines').not.toContain(line);
    }
  });

  test('E-INT-04 at least 12 distinct reactions; each ≤ 2.5 s and interruptible', async ({
    page,
  }) => {
    test.setTimeout(300_000); // about 29 gestures, each waiting for its reaction of 1–2 s to end (~110 s idle, 170 s busy)
    await openApp(page, { at: `${DAY}T15:00` });
    const gestures = await Gestures.attach(page);
    await recordReactions(page);
    // Each gesture starts a reaction; the next one waits until it has ended.
    const play = async (what: string, act: () => Promise<void>): Promise<void> => {
      const before = (await reactionLog(page)).length;
      await act();
      await expect
        .poll(async () => (await reactionLog(page)).length, {
          message: `${what} starts a reaction`,
          timeout: 3_000,
        })
        .toBeGreaterThan(before);
      await expect
        .poll(async () => (await reactionLog(page)).at(-1)?.end ?? null, {
          message: `${what}: the reaction ends`,
          timeout: 4_000,
        })
        .not.toBeNull();
    };
    for (const { zone } of await touchableZones(page)) {
      for (const taps of [1, 2, 3]) {
        await play(`${taps} tap(s) on ${zone}`, async () => {
          await gestures.multiTap(await pointFor(page, zone), taps);
        });
      }
      await play(`long press on ${zone}`, async () => {
        await gestures.longPress(await pointFor(page, zone));
      });
    }
    for (const direction of ['left', 'right', 'up', 'down'] as const) {
      await play(`swipe ${direction}`, async () => {
        await gestures.swipe(await pointFor(page, 'body'), direction);
      });
    }
    await play('shake', () => gestures.shake());
    const log = await reactionLog(page);
    const ids = new Set(log.map((entry) => entry.id));
    expect(ids.size, [...ids].join(', ')).toBeGreaterThanOrEqual(12);
    for (const entry of log) {
      expect((entry.end ?? Infinity) - entry.start, `${entry.id} lasts at most 2.5 s`).toBeLessThan(
        2_500,
      );
    }

    // A new gesture interrupts the running reaction: it ends when the next one starts. A swipe is
    // recognised on release (a single tap waits for a possible second tap).
    const before = log.length;
    await gestures.longPress(await requireZonePoint(page, 'body'));
    await gestures.swipe(await requireZonePoint(page, 'body'), 'up');
    await expect
      .poll(async () => (await reactionLog(page)).length, { timeout: 3_000 })
      .toBeGreaterThanOrEqual(before + 2);
    const [first, second] = (await reactionLog(page)).slice(before);
    expect(second?.id, 'the swipe starts another reaction').not.toBe(first?.id);
    expect(first?.end, 'the long-press reaction ends when the swipe reaction starts').toBeCloseTo(
      second?.start ?? 0,
      -2,
    );
  });
});

test.describe('input and comfort (AC4.4)', () => {
  test('E-INT-05 touch, mouse and pen all reach the character', async ({ page }) => {
    await openApp(page, { at: `${DAY}T19:30` });
    const gestures = await Gestures.attach(page);
    const inputs: readonly [string, (point: Point) => Promise<void>][] = [
      ['touch', (point) => gestures.tap(point)],
      ['mouse', (point) => gestures.mouseClick(point)],
      ['pen', (point) => gestures.penTap(point)],
    ];
    for (const [name, act] of inputs) {
      await resetBubble(page);
      await act(await pointFor(page, 'body'));
      await expect(bubble(page), name).toHaveText(FIXED_LINES.evening);
    }
  });

  test('E-INT-06 taps, multi-taps and long presses never zoom, scroll or select text', async ({
    page,
  }) => {
    await openApp(page, { at: `${DAY}T19:30` });
    const gestures = await Gestures.attach(page);
    const stageBox = await stage(page).boundingBox();
    if (!stageBox) throw new Error('No stage box.');
    await markDocument(page);
    const background: Point = { x: stageBox.x + 30, y: stageBox.y + stageBox.height * 0.75 };
    for (const point of [await pointFor(page, 'body'), await pointFor(page, 'face'), background]) {
      await gestures.multiTap(point, 2, 80);
      await gestures.multiTap(point, 3, 80);
      await gestures.longPress(point, 1_000);
    }
    await page.waitForTimeout(500); // a double-tap zoom would animate meanwhile
    await expectSameDocument(page);
    expect(await viewportState(page)).toEqual({ scale: 1, scrollX: 0, scrollY: 0, selection: '' });
    expect(await stage(page).boundingBox(), 'the stage did not move').toEqual(stageBox);
  });

  test('E-INT-08 swipes never navigate the browser back, zoom or scroll', async ({ page }) => {
    // Regression guard for QA-001 (fixed in caa1986): about half of the serial runs of the swipe
    // sequence below navigated back (browser swipe-to-go-back) while only <body> had
    // `overscroll-behavior`; the root scroller takes it from <html>.
    test.slow(); // two zones × eight gestures: 18–27 s, at the edge of the default 30 s when busy
    await openApp(page, { at: `${DAY}T19:30` });
    const root = await page.evaluate(
      () => getComputedStyle(document.documentElement).overscrollBehaviorX,
    );
    expect(root, 'overscroll-behavior-x of <html>').toMatch(/^(none|contain)$/);

    const gestures = await Gestures.attach(page);
    await markDocument(page);
    for (const zone of ['body', 'face'] as const) {
      const point = await pointFor(page, zone);
      await gestures.multiTap(point, 2, 80);
      await gestures.multiTap(point, 3, 80);
      await gestures.longPress(point, 1_000);
      for (const direction of ['up', 'down', 'left', 'right'] as const) {
        await gestures.swipe(point, direction, 200, 150);
      }
    }
    await page.waitForTimeout(500);
    await expectSameDocument(page);
    expect(await viewportState(page)).toEqual({ scale: 1, scrollX: 0, scrollY: 0, selection: '' });
  });

  test('E-INT-07 an interaction gives a light haptic tick', async ({ page }) => {
    await openApp(page, { at: `${DAY}T19:30` });
    const gestures = await Gestures.attach(page);
    await gestures.tap(await pointFor(page, 'body'));
    await expect(bubble(page)).toBeVisible();
    const { vibrate } = await qaRecord(page);
    expect(vibrate.length, 'navigator.vibrate calls').toBeGreaterThanOrEqual(1);
    const total = (pattern: unknown): number =>
      Array.isArray(pattern)
        ? pattern.reduce<number>(
            (sum, value, index) => sum + (index % 2 === 0 ? Number(value) : 0),
            0,
          )
        : Number(pattern);
    for (const pattern of vibrate)
      expect(total(pattern), 'vibration length (ms)').toBeLessThanOrEqual(50);
  });
});

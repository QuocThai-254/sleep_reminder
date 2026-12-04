/**
 * Motion (owner: session 06): PROJECT AC3.3 (frame rate, pause while hidden), AC3.4 (reduced
 * motion), AC6.1 (ambient animation in every place) and a web proxy of AC9.2 (cold start). Measured
 * on the rendered result, so they hold for any animation technique.
 * The frame-rate and cold-start tests are slow and sensitive to machine load: they run only with
 * `QA_PERF=1` and one worker (docs/qa/README.md).
 */
import type { Page } from '@playwright/test';
import type { SceneId } from '../../src/contracts/index.ts';
import { TEST_IDS } from '../../src/contracts/index.ts';
import {
  DAY,
  SCENE_TIMES,
  TIME_ZONE,
  local,
  openApp,
  stage,
  waitForPaintedStage,
} from './support/app';
import { expect, setPageHidden, test } from './support/fixtures';
import { Gestures, requireZonePoint } from './support/gestures';
import { characterDisplacement, measureFps, screenshotChanges } from './support/motion';

const SAMPLE_SCENES: readonly SceneId[] = ['sleep', 'morning', 'lunch', 'evening', 'night-chill'];
const sampleTimes = SCENE_TIMES.filter(
  ({ scene, time }) => SAMPLE_SCENES.includes(scene) && time !== '00:10',
);

test.describe('reduced motion (AC3.4)', () => {
  test.use({ reducedMotion: 'reduce' });

  for (const { time, scene } of sampleTimes) {
    test(`E-MOT-01 ${scene}: the stage stays nearly still`, async ({ page }) => {
      await openApp(page, { at: `${DAY}T${time}` });
      // The painting fades in once decoded, which on a busy machine ends well after 800 ms.
      await waitForPaintedStage(page);
      const changes = await screenshotChanges(page, stage(page), 5, 400);
      // Provisional ceiling until the final art lands: 2 % of the stage pixels per 0.4 s.
      expect(Math.max(...changes), `changed share per frame: ${changes.join(', ')}`).toBeLessThan(
        0.02,
      );
    });
  }

  test('E-MOT-02 a reaction moves less than half as far as with full motion', async ({ page }) => {
    const hop = async (): Promise<number> => {
      await openApp(page, { at: `${DAY}T09:30` });
      await page.waitForTimeout(500);
      const gestures = await Gestures.attach(page);
      const point = await requireZonePoint(page, 'feet');
      const measuring = characterDisplacement(page, 1_200);
      await gestures.tap(point);
      return measuring;
    };
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const full = await hop();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const reduced = await hop();
    expect(full, 'a foot tap makes him move with full motion (px)').toBeGreaterThan(4);
    expect(
      reduced,
      `reduced ${reduced.toFixed(1)} px vs full ${full.toFixed(1)} px`,
    ).toBeLessThanOrEqual(full * 0.5);
  });
});

test.describe('ambient animation (AC6.1)', () => {
  /** Faint overlays count (a glow, steam): a pixel whose RGB values changed by more than 6 in total. */
  const FAINT = 6;
  /**
   * 0.2 % of the stage within 3.2 s, measured against the first frame so a slow glow adds up: above what
   * the ticking wall clock changes on its own (NC-33) and well below every place measured on 731ba3e.
   */
  const MIN_SHARE = 0.002;
  /** Every place and light of AC6.1 except lunch, whose place depends on the date (test below). */
  const PLACES: readonly { time: string; scene: SceneId; location: string }[] = [
    { time: '02:00', scene: 'sleep', location: 'bedroom' },
    { time: '08:10', scene: 'wake-up', location: 'bedroom' },
    { time: '09:30', scene: 'morning', location: 'street-morning' },
    { time: '19:30', scene: 'evening', location: 'night-food-street' },
    { time: '22:30', scene: 'night-chill', location: 'bedroom' },
  ];

  async function expectAmbient(page: Page, what: string): Promise<void> {
    // Measure the background only: take the speech bubble and everything the character paints out of
    // the capture, i.e. the largest box around him without a painting (his slot in the scene: the
    // sprite, his idle overlays such as the z's and the steam next to the SVG, his static shadow).
    // Opacity 0 !important also hides children that set their own visibility, whatever animates.
    await page.evaluate(
      ({ stageId, characterId, bubbleId }) => {
        const root = document.querySelector(`[data-testid="${stageId}"]`);
        const figure = document.querySelector(`[data-testid="${characterId}"]`);
        if (!root || !figure) throw new Error('No stage or no character.');
        const area = (node: Element): number => {
          const box = node.getBoundingClientRect();
          return box.width * box.height;
        };
        const holdsPainting = (node: Element): boolean =>
          [...node.querySelectorAll('img')].some((img) => area(img) >= 0.5 * area(root));
        let box: Element = figure;
        while (box.parentElement && box.parentElement !== root && !holdsPainting(box.parentElement))
          box = box.parentElement;
        for (const node of [box, document.querySelector(`[data-testid="${bubbleId}"]`)]) {
          (node as ElementCSSInlineStyle | null)?.style.setProperty('opacity', '0', 'important');
        }
      },
      { stageId: TEST_IDS.stage, characterId: TEST_IDS.character, bubbleId: TEST_IDS.bubble },
    );
    await page.waitForTimeout(1_000); // the cross-fade and the image decoding settle
    const changes = await screenshotChanges(page, stage(page), 5, 800, FAINT, 'first');
    expect(
      Math.max(...changes),
      `${what}: changed share against the first frame: ${changes.join(', ')}`,
    ).toBeGreaterThan(MIN_SHARE);
  }

  for (const { time, scene, location } of PLACES) {
    test(`E-MOT-05 ${scene} (${location}): the background has ambient animation`, async ({
      page,
    }) => {
      await openApp(page, { at: `${DAY}T${time}` });
      await expect(stage(page)).toHaveAttribute('data-location', location);
      await expectAmbient(page, `${scene} ${location}`);
    });
  }

  test('E-MOT-05 lunch at the office, the cafe and the kitchen: ambient animation', async ({
    page,
  }) => {
    test.slow(); // up to a few dates, each measured for 3.2 s
    const seen = new Set<string>();
    for (let day = 1; day <= 14 && seen.size < 3; day++) {
      await openApp(page, { at: `2026-12-${String(day).padStart(2, '0')}T11:30` });
      const location = (await stage(page).getAttribute('data-location')) ?? '';
      if (seen.has(location)) continue;
      seen.add(location);
      await expectAmbient(page, `lunch ${location}`);
    }
    expect([...seen].sort(), 'lunch places found in two weeks').toEqual([
      'cafe',
      'kitchen',
      'office',
    ]);
  });
});

test.describe('animation while hidden (AC3.3)', () => {
  test('E-MOT-03 every animation pauses while the app is hidden', async ({ page }) => {
    await openApp(page, { at: `${DAY}T19:30` });
    // The painting fades in once decoded (later under load); the pause is about the looping
    // animations, so wait until the stage is painted and one-off transitions have ended.
    await waitForPaintedStage(page);
    await setPageHidden(page, true);
    await page.waitForTimeout(300);
    const changes = await screenshotChanges(page, stage(page), 4, 400);
    expect(Math.max(...changes), `changed share per frame: ${changes.join(', ')}`).toBeLessThan(
      0.0005,
    );
    const running = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((animation) => animation.playState === 'running')
        .map((animation) => (animation as CSSAnimation).animationName ?? animation.id),
    );
    expect(running, 'animations still running while hidden').toEqual([]);
  });
});

test.describe('frame rate (AC3.3) @perf', () => {
  test.skip(process.env.QA_PERF !== '1', 'Run with QA_PERF=1 and --workers=1.');

  for (const { time, scene } of sampleTimes) {
    test(`E-MOT-04 ${scene}: at least 55 fps with 4× CPU throttling on 390×844`, async ({
      page,
    }) => {
      await openApp(page, { at: `${DAY}T${time}` });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.waitForTimeout(1_000);
      const fps = await measureFps(page, 3_000);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      test.info().annotations.push({ type: 'fps', description: `${scene}: ${fps.toFixed(1)}` });
      expect(fps).toBeGreaterThanOrEqual(55);
    });
  }
});

interface StartupState {
  /** Hooks set, the painting decoded and a sprite shown. */
  ready?: boolean;
  /** The same, and no one-off transition (the fade-in) running. */
  settled?: boolean;
  pending?: boolean;
}

/**
 * Runs before the app and flags when the stage is first painted and when it has settled. The times are
 * taken outside the page: `context.clock` also fakes `performance` in the page.
 */
function startupProbe({ stageId, characterId }: { stageId: string; characterId: string }): void {
  const state: StartupState = {};
  (window as unknown as { __qaStartup: StartupState }).__qaStartup = state;
  const area = (node: Element): number => {
    const box = node.getBoundingClientRect();
    return box.width * box.height;
  };
  const check = (): void => {
    const root = document.querySelector(`[data-testid="${stageId}"]`);
    const figure = document.querySelector(`[data-testid="${characterId}"]`);
    if (state.ready === undefined && !state.pending && root && figure) {
      const hooks = ['data-scene', 'data-location', 'data-lighting', 'data-pose', 'data-outfit'];
      const paintings = [...root.querySelectorAll('img')].filter(
        (img) => area(img) >= 0.5 * area(root),
      );
      const painted =
        hooks.every((name) => root.hasAttribute(name)) &&
        [...figure.querySelectorAll('img, image')].some((sprite) => area(sprite) > 0) &&
        paintings.length > 0 &&
        paintings.every((img) => img.complete && img.naturalWidth > 0);
      if (painted) {
        state.pending = true;
        void Promise.all(paintings.map((img) => img.decode().catch(() => undefined))).then(() => {
          state.ready = true;
        });
      }
    }
    const transitions = document
      .getAnimations()
      .some(
        (animation) =>
          animation.playState === 'running' &&
          animation.effect?.getComputedTiming().iterations !== Infinity,
      );
    if (state.ready !== undefined && !transitions) {
      state.settled = true;
      return;
    }
    requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}

test.describe('cold start (AC9.2) @perf', () => {
  test.skip(process.env.QA_PERF !== '1', 'Run with QA_PERF=1 and --workers=1.');

  /** Web proxy of AC9.2 on a slow phone (supervisor, 2026-12-04): 4× CPU throttling, 390 × 844. */
  const BUDGET_MS = 2_500;
  /** Cold starts per scene; the median is checked (a shared machine adds noise). */
  const RUNS = 5;

  for (const { time, scene } of [
    { time: '09:30', scene: 'morning' },
    { time: '19:30', scene: 'evening' },
  ] as const) {
    test(`E-MOT-06 ${scene}: a cold start paints the scene and the character within 2.5 s`, async ({
      browser,
    }, testInfo) => {
      test.setTimeout(180_000);
      const runs: { ready: number; settled: number }[] = [];
      const flagged = (key: string): boolean =>
        (window as unknown as { __qaStartup?: Record<string, boolean | undefined> }).__qaStartup?.[
          key
        ] === true;
      for (let run = 0; run < RUNS; run++) {
        // A new context each time: empty cache and empty IndexedDB, as on a first start.
        const context = await browser.newContext({
          baseURL: testInfo.project.use.baseURL,
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
          locale: 'en-US',
          timezoneId: TIME_ZONE,
        });
        await context.clock.setFixedTime(local(`${DAY}T${time}`));
        await context.addInitScript(startupProbe, {
          stageId: TEST_IDS.stage,
          characterId: TEST_IDS.character,
        });
        const page = await context.newPage();
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        const cdp = await context.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        // Wall-clock time from the navigation request, polled every 20 ms.
        const started = Date.now();
        await page.goto('./', { waitUntil: 'commit' });
        const wait = { timeout: 60_000, polling: 20 };
        await page.waitForFunction(flagged, 'ready', wait);
        const ready = Date.now() - started;
        await page.waitForFunction(flagged, 'settled', wait);
        const settled = Date.now() - started;
        await expect(stage(page)).toHaveAttribute('data-scene', scene);
        expect(errors, 'page errors').toEqual([]);
        runs.push({ ready, settled });
        await context.close();
      }
      const summary =
        `${scene}: painted ${runs.map((r) => r.ready).join(', ')} ms; ` +
        `settled (fade-in done) ${runs.map((r) => r.settled).join(', ')} ms`;
      testInfo.annotations.push({ type: 'cold start', description: summary });
      console.log(`E-MOT-06 ${summary}`);
      const median = runs.map((r) => r.ready).sort((a, b) => a - b)[Math.floor(RUNS / 2)] ?? NaN;
      expect(median, `median of ${RUNS} cold starts to a painted scene (ms)`).toBeLessThanOrEqual(
        BUDGET_MS,
      );
    });
  }
});

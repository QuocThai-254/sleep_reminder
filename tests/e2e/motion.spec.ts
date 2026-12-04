/**
 * Motion (owner: session 06): PROJECT AC3.3 (frame rate, pause while hidden) and AC3.4 (reduced
 * motion). Measured on the rendered result, so they hold for any animation technique.
 * The frame-rate test is slow and sensitive to machine load: it runs only with `QA_PERF=1` and one
 * worker (docs/qa/README.md).
 */
import type { SceneId } from '../../src/contracts/index.ts';
import { DAY, SCENE_TIMES, openApp, stage } from './support/app';
import { expect, notLanded, setPageHidden, test } from './support/fixtures';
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
      await page.waitForTimeout(800); // let entrance transitions finish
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
  for (const { time, scene } of sampleTimes) {
    test(`E-MOT-05 ${scene}: the background has ambient animation`, async ({ page }) => {
      notLanded('T32/T33 (03): the stub backgrounds are still gradients.');
      await openApp(page, { at: `${DAY}T${time}` });
      // Measure the background only: hide the character and the speech bubble for the capture.
      await page.evaluate(() => {
        for (const selector of ['[data-testid="character"]', '[data-testid="bubble"]']) {
          const element = document.querySelector<HTMLElement | SVGElement>(selector);
          if (element) element.style.visibility = 'hidden';
        }
      });
      const changes = await screenshotChanges(page, stage(page), 6, 400);
      expect(
        Math.max(...changes),
        `changed share per frame: ${changes.join(', ')}`,
      ).toBeGreaterThan(0.001);
    });
  }
});

test.describe('animation while hidden (AC3.3)', () => {
  test('E-MOT-03 every animation pauses while the app is hidden', async ({ page }) => {
    await openApp(page, { at: `${DAY}T19:30` });
    await page.waitForTimeout(500);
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

/**
 * Scene engine end to end (owner: session 06): PROJECT §3 and AC1.1–AC1.5, AC6.2.
 * Time comes from the debug URL parameters (`at`, `speed`, `seed`) or from Playwright's fake clock,
 * which drives the app's own timers at speed 1 without waiting in real time.
 */
import type { Locator } from '@playwright/test';
import type { SceneId } from '../../src/contracts/index.ts';
import {
  DAY,
  SCENE_TIMES,
  appUrl,
  expectSameDocument,
  expectScene,
  local,
  markDocument,
  openApp,
  stage,
  stageHooks,
} from './support/app';
import { expect, setPageHidden, test } from './support/fixtures';
import { SCENE_HOOKS } from './support/hooks';

/** `HH:MM` of the scene clock: its `datetime` (the `scene-clock` hook, 03) or its text. */
async function clockTime(clock: Locator): Promise<string | undefined> {
  const source = (await clock.getAttribute('datetime')) ?? (await clock.textContent()) ?? '';
  return /(\d{2}:\d{2})/.exec(source)?.[1];
}

test.describe('scene per time (PROJECT §3, AC1.1)', () => {
  for (const { time, scene } of SCENE_TIMES) {
    test(`E-SCN-01 ${time} shows ${scene} with its location, lighting, pose and outfit`, async ({
      page,
    }) => {
      await openApp(page, { at: `${DAY}T${time}` });
      await expectScene(page, scene);
    });
  }

  test('E-SCN-02 every boundary minute of AC1.1 shows the right scene', async ({ page }) => {
    test.slow(); // sixteen page loads, each with its painting
    const cases: readonly [string, SceneId][] = [
      ['00:00', 'night-chill'],
      ['00:19', 'night-chill'],
      ['00:20', 'sleep'],
      ['07:59', 'sleep'],
      ['08:00', 'wake-up'],
      ['08:29', 'wake-up'],
      ['08:30', 'morning'],
      ['10:59', 'morning'],
      ['11:00', 'lunch'],
      ['12:59', 'lunch'],
      ['13:00', 'afternoon'],
      ['17:59', 'afternoon'],
      ['18:00', 'evening'],
      ['20:59', 'evening'],
      ['21:00', 'night-chill'],
      ['23:59', 'night-chill'],
    ];
    for (const [time, scene] of cases) {
      await test.step(`${time} → ${scene}`, async () => {
        await page.goto(appUrl({ at: `${DAY}T${time}` }));
        await expectScene(page, scene);
      });
    }
  });
});

test.describe('scene changes while the app is open (AC1.2)', () => {
  const boundaries: readonly { at: string; from: SceneId; to: SceneId }[] = [
    { at: '00:20', from: 'night-chill', to: 'sleep' },
    { at: '08:00', from: 'sleep', to: 'wake-up' },
    { at: '21:00', from: 'evening', to: 'night-chill' },
  ];
  for (const { at, from, to } of boundaries) {
    test(`E-SCN-03 ${from} → ${to} within 5 s of ${at} without a reload`, async ({ page }) => {
      const boundary = local(`${DAY}T${at}`).getTime();
      await page.clock.install({ time: new Date(boundary - 10_000) });
      // Loading 4.5 s before the boundary puts a slow timer's ticks just past +5 s: a 10 s tick
      // would fire at +5.5 s and fail, the 1 s tick fires at +0.5 s.
      await page.clock.pauseAt(new Date(boundary - 4_500));
      await openApp(page, { debug: true });
      await expectScene(page, from);
      await markDocument(page);

      await page.clock.runFor(3_500); // 1 s before the boundary
      await expect(stage(page)).toHaveAttribute('data-scene', from);
      await page.clock.runFor(6_000); // 5 s after the boundary; the fake clock is paused again
      await expectScene(page, to);
      await expectSameDocument(page);
    });
  }

  test('E-SCN-04 at debug speed ×60 the scene follows the clock across boundaries', async ({
    page,
  }) => {
    test.slow(); // real time: ten seconds before each boundary, so a slow page load cannot miss it
    await openApp(page, { at: `${DAY}T10:50`, speed: 60 });
    await expectScene(page, 'morning');
    await markDocument(page);
    await expect(stage(page)).toHaveAttribute('data-scene', 'lunch', { timeout: 20_000 });
    await expectScene(page, 'lunch');

    await page.goto(appUrl({ at: `${DAY}T17:50`, speed: 60 }));
    await expectScene(page, 'afternoon');
    await markDocument(page);
    await expect(stage(page)).toHaveAttribute('data-scene', 'evening', { timeout: 20_000 });
    await expectScene(page, 'evening');
    await expectSameDocument(page);
  });

  test('E-SCN-05 a whole day passes through the scenes in order without flicker', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.clock.install({ time: local(`${DAY}T00:00:00`) });
    await page.clock.pauseAt(local(`${DAY}T00:00:30`));
    await openApp(page, { debug: true });
    await page.evaluate(() => {
      const root = document.querySelector('[data-testid="stage"]');
      const log: { scene: string | null; at: number }[] = [];
      (window as unknown as { __qaScenes: typeof log }).__qaScenes = log;
      if (!root) return;
      log.push({ scene: root.getAttribute('data-scene'), at: Date.now() });
      new MutationObserver(() => {
        const scene = root.getAttribute('data-scene');
        if (scene !== log.at(-1)?.scene) log.push({ scene, at: Date.now() });
      }).observe(root, { attributes: true, attributeFilter: ['data-scene'] });
    });
    // One-minute steps: every due timer fires once per step, like a phone left on for a day.
    for (let minute = 0; minute < 24 * 60; minute++) await page.clock.fastForward(60_000);

    const log = await page.evaluate(
      () => (window as unknown as { __qaScenes: { scene: string; at: number }[] }).__qaScenes,
    );
    const expected: readonly [SceneId, string][] = [
      ['night-chill', `${DAY}T00:00:30`],
      ['sleep', `${DAY}T00:20`],
      ['wake-up', `${DAY}T08:00`],
      ['morning', `${DAY}T08:30`],
      ['lunch', `${DAY}T11:00`],
      ['afternoon', `${DAY}T13:00`],
      ['evening', `${DAY}T18:00`],
      ['night-chill', `${DAY}T21:00`],
    ];
    expect(log.map((entry) => entry.scene)).toEqual(expected.map(([scene]) => scene));
    log.forEach((entry, index) => {
      const due = local(expected[index]![1]).getTime();
      expect(entry.at - due, `${entry.scene} starts on time`).toBeGreaterThanOrEqual(0);
      expect(entry.at - due, `${entry.scene} starts on time`).toBeLessThanOrEqual(60_000);
    });
  });

  test('E-SCN-06 the scene is re-checked as soon as the app is visible again', async ({ page }) => {
    await page.clock.install({ time: local(`${DAY}T07:59:00`) });
    await page.clock.pauseAt(local(`${DAY}T07:59:30`));
    await openApp(page, { debug: true });
    await expectScene(page, 'sleep');

    await setPageHidden(page, true);
    await page.clock.fastForward('02:00'); // 08:01:30 while the app is in the background
    // ARCHITECTURE §4: the tick runs only while the page is visible.
    await expect(stage(page)).toHaveAttribute('data-scene', 'sleep');
    await setPageHidden(page, false);
    // The fake clock stays paused, so only the visibility handler can have updated the stage.
    await expectScene(page, 'wake-up');
  });
});

test.describe('daily locations (AC1.3, AC1.4)', () => {
  test('E-SCN-07 the lunch location is fixed per seed and date; the afternoon follows it', async ({
    page,
  }) => {
    await openApp(page, { at: `${DAY}T12:00` });
    const lunch = (await expectScene(page, 'lunch')).location;
    await page.goto(appUrl({ at: `${DAY}T12:45` }));
    expect((await expectScene(page, 'lunch')).location, 'same seed and date').toBe(lunch);
    await page.reload();
    expect((await expectScene(page, 'lunch')).location, 'after a reload').toBe(lunch);

    await page.goto(appUrl({ at: `${DAY}T15:00` }));
    const afternoon = (await expectScene(page, 'afternoon')).location;
    if (lunch === 'kitchen') expect(['office', 'cafe']).toContain(afternoon);
    else expect(afternoon, 'afternoon keeps the lunch office or cafe').toBe(lunch);
  });

  test('E-SCN-08 lunch locations vary by date; kitchen days cook in the chef outfit', async ({
    page,
  }) => {
    test.slow(); // many dates, each with its painting; timed out once under the full parallel run
    const seen = new Map<string, string>();
    for (let day = 1; day <= 21; day++) {
      const date = `2026-12-${String(day).padStart(2, '0')}`;
      await page.goto(appUrl({ at: `${date}T12:00` }));
      const hooks = await expectScene(page, 'lunch'); // kitchen ⇒ chef + cook is checked here
      seen.set(date, hooks.location ?? '');
      await page.goto(appUrl({ at: `${date}T15:00` }));
      const afternoon = (await expectScene(page, 'afternoon')).location;
      if (hooks.location !== 'kitchen') expect(afternoon).toBe(hooks.location);
    }
    expect(new Set(seen.values())).toEqual(new Set(['office', 'cafe', 'kitchen']));

    const otherSeed: string[] = [];
    for (let day = 1; day <= 21; day++) {
      const date = `2026-12-${String(day).padStart(2, '0')}`;
      await page.goto(appUrl({ at: `${date}T12:00`, seed: 'fedcba9876543210fedcba9876543210' }));
      otherSeed.push((await stageHooks(page)).location ?? '');
    }
    expect(otherSeed, 'another install seed gives another sequence').not.toEqual([
      ...seen.values(),
    ]);
  });
});

test.describe('real-time details (AC1.5, AC6.2)', () => {
  test('E-SCN-09 the scene shows a clock with the current time', async ({ page }) => {
    // Regression guard for QA-013 (`datetime` as YYYY-MM-DDTHH:MM since bc79997).
    await page.clock.install({ time: local(`${DAY}T19:07:00`) });
    await page.clock.pauseAt(local(`${DAY}T19:07:30`));
    await openApp(page, { debug: true });
    // The hook, else the first <time> in the stage; an analog clock keeps `datetime`.
    const clock = stage(page)
      .getByTestId(SCENE_HOOKS.sceneClock)
      .or(stage(page).locator('time'))
      .first();
    await expect(clock).toBeVisible();
    await expect.poll(() => clockTime(clock)).toBe('19:07');
    await page.clock.runFor(60_000);
    await expect.poll(() => clockTime(clock)).toBe('19:08');
    if ((await clock.getAttribute('datetime')) !== null) {
      await expect(clock).toHaveAttribute('datetime', new RegExp(`^${DAY}T19:08`));
    }
  });

  test('E-SCN-10 a scene change cross-fades in at most 800 ms', async ({ page }) => {
    await page.clock.install({ time: local(`${DAY}T20:59:50`) });
    await page.clock.pauseAt(local(`${DAY}T20:59:58`));
    await openApp(page, { debug: true });
    await page.clock.runFor(3_000);
    await expect(stage(page)).toHaveAttribute('data-scene', 'night-chill');
    const durations = await stage(page).evaluate((root) =>
      root
        .getAnimations({ subtree: true })
        .map((animation) => Number(animation.effect?.getComputedTiming().endTime ?? 0))
        .filter((end) => Number.isFinite(end) && end > 0),
    );
    expect(durations.length, 'a transition runs when the scene changes').toBeGreaterThan(0);
    for (const duration of durations) expect(duration).toBeLessThanOrEqual(800);
  });
});

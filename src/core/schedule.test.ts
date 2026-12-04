/** @vitest-environment node */
import { describe, expect, it } from 'vitest';
import type { SceneId, SceneState } from '../contracts';
import { FIXED_LINES } from '../content';
import { addDays, atLocal, dayKeyOf } from './day';
import { rngFor } from './rng';
import {
  SCENE_WINDOWS,
  afternoonLocationOf,
  lunchLocationOf,
  nextLunchAt,
  resolveScene,
  sceneTimeOn,
} from './schedule';

const SEED = '0123456789abcdef0123456789abcdef';
const SEEDS = ['seed', SEED, 'ffffffffffffffffffffffffffffffff'];
const on = (day: number, hours: number, minutes: number, seconds = 0): Date =>
  new Date(2026, 11, day, hours, minutes, seconds);
const time = (value: string): [number, number] => {
  const [hours = NaN, minutes = NaN] = value.split(':').map(Number);
  return [hours, minutes];
};

describe('resolveScene: PROJECT §3 boundary minutes (AC1.1)', () => {
  // [time on 2026-12-04, scene, start, end]
  it.each<[string, SceneId, Date, Date]>([
    ['00:00', 'night-chill', on(3, 21, 0), on(4, 0, 20)],
    ['00:19', 'night-chill', on(3, 21, 0), on(4, 0, 20)],
    ['00:20', 'sleep', on(4, 0, 20), on(4, 8, 0)],
    ['07:59', 'sleep', on(4, 0, 20), on(4, 8, 0)],
    ['08:00', 'wake-up', on(4, 8, 0), on(4, 8, 30)],
    ['08:29', 'wake-up', on(4, 8, 0), on(4, 8, 30)],
    ['08:30', 'morning', on(4, 8, 30), on(4, 11, 0)],
    ['10:59', 'morning', on(4, 8, 30), on(4, 11, 0)],
    ['11:00', 'lunch', on(4, 11, 0), on(4, 13, 0)],
    ['12:59', 'lunch', on(4, 11, 0), on(4, 13, 0)],
    ['13:00', 'afternoon', on(4, 13, 0), on(4, 18, 0)],
    ['17:59', 'afternoon', on(4, 13, 0), on(4, 18, 0)],
    ['18:00', 'evening', on(4, 18, 0), on(4, 21, 0)],
    ['20:59', 'evening', on(4, 18, 0), on(4, 21, 0)],
    ['21:00', 'night-chill', on(4, 21, 0), on(5, 0, 20)],
    ['23:59', 'night-chill', on(4, 21, 0), on(5, 0, 20)],
  ])('%s is %s', (clock, scene, start, end) => {
    const [hours, minutes] = time(clock);
    for (const seed of SEEDS) {
      const state = resolveScene(on(4, hours, minutes), seed);
      expect(state).toMatchObject({ scene, start, end, dayKey: '2026-12-04' });
      // The last second of the minute is still the same scene.
      expect(resolveScene(on(4, hours, minutes, 59), seed).scene).toBe(scene);
    }
  });

  it('shows the look of PROJECT §3 for the scenes without daily choices', () => {
    const look = (hours: number, minutes: number): Partial<SceneState> => {
      const { location, lighting, pose, defaultOutfit, fixedLine } = resolveScene(
        on(4, hours, minutes),
        SEED,
      );
      return { location, lighting, pose, defaultOutfit, fixedLine };
    };
    expect(look(3, 0)).toEqual({
      location: 'bedroom',
      lighting: 'dark',
      pose: 'lie-sleep',
      defaultOutfit: 'pajamas',
      fixedLine: FIXED_LINES.sleep,
    });
    expect(look(8, 10)).toEqual({
      location: 'bedroom',
      lighting: 'morning',
      pose: 'sleepy',
      defaultOutfit: 'pajamas',
      fixedLine: null,
    });
    expect(look(9, 30)).toEqual({
      location: 'street-morning',
      lighting: 'morning',
      pose: 'stand',
      defaultOutfit: 'hoodie',
      fixedLine: null,
    });
    expect(look(19, 30)).toEqual({
      location: 'night-food-street',
      lighting: 'night',
      pose: 'stand',
      defaultOutfit: 'casual-jacket',
      fixedLine: FIXED_LINES.evening,
    });
    for (const [hours, minutes] of [
      [22, 30],
      [0, 10],
    ] as const) {
      expect(look(hours, minutes)).toEqual({
        location: 'bedroom',
        lighting: 'night-lamp',
        pose: 'sit-laptop',
        defaultOutfit: 'pajamas',
        fixedLine: FIXED_LINES.nightChill,
      });
    }
  });

  it('uses fixed lines only in evening, night-chill and sleep (AC4.3)', () => {
    const withLine = SCENE_WINDOWS.map((w) =>
      resolveScene(sceneTimeOn('2026-12-04', w.scene, 5), SEED),
    )
      .filter((state) => state.fixedLine !== null)
      .map((state) => state.scene);
    expect(withLine.sort()).toEqual(['evening', 'night-chill', 'sleep']);
  });

  it('keeps start <= now < end and the local day key for every 10 minutes of a year', () => {
    for (let minute = 0; minute < 366 * 24 * 60; minute += 10) {
      const now = atLocal('2026-01-01', minute);
      const state = resolveScene(now, SEED);
      expect(state.start.getTime()).toBeLessThanOrEqual(now.getTime());
      expect(state.end.getTime()).toBeGreaterThan(now.getTime());
      expect(state.dayKey).toBe(dayKeyOf(now));
    }
  });
});

describe('daily locations (AC1.3, AC1.4)', () => {
  const days = Array.from({ length: 365 }, (_, i) => addDays('2026-12-04', i));

  it('follows ARCHITECTURE §6 exactly', () => {
    for (const seed of SEEDS) {
      for (const key of days) {
        const lunch = ['office', 'cafe', 'kitchen'][
          Math.floor(rngFor(seed, 'lunch-location', key)() * 3)
        ];
        const afternoon =
          lunch === 'kitchen'
            ? ['office', 'cafe'][Math.floor(rngFor(seed, 'afternoon-location', key)() * 2)]
            : lunch;
        expect(lunchLocationOf(seed, key)).toBe(lunch);
        expect(afternoonLocationOf(seed, key)).toBe(afternoon);
      }
    }
  });

  it('matches an independent reference for a known seed', () => {
    const week = days.slice(0, 7);
    expect(week.map((key) => lunchLocationOf(SEED, key))).toEqual([
      'cafe',
      'office',
      'cafe',
      'office',
      'kitchen',
      'kitchen',
      'office',
    ]);
    expect(week.map((key) => afternoonLocationOf(SEED, key))).toEqual([
      'cafe',
      'office',
      'cafe',
      'office',
      'office',
      'cafe',
      'office',
    ]);
  });

  it('is the same all through lunch and afternoon, and follows the afternoon rule', () => {
    for (const seed of SEEDS) {
      for (const key of days) {
        const lunch = [11 * 60, 12 * 60 + 59].map(
          (minute) => resolveScene(atLocal(key, minute), seed).location,
        );
        const afternoon = [13 * 60, 17 * 60 + 59].map(
          (minute) => resolveScene(atLocal(key, minute), seed).location,
        );
        expect(lunch[1]).toBe(lunch[0]);
        expect(afternoon[1]).toBe(afternoon[0]);
        expect(['office', 'cafe', 'kitchen']).toContain(lunch[0]);
        expect(['office', 'cafe']).toContain(afternoon[0]);
        if (lunch[0] !== 'kitchen') expect(afternoon[0]).toBe(lunch[0]);
      }
    }
  });

  it('dresses him as a chef who cooks in the kitchen, casual elsewhere (AC1.4)', () => {
    for (const key of days) {
      const state = resolveScene(atLocal(key, 12 * 60), SEED);
      if (state.location === 'kitchen') {
        expect(state).toMatchObject({ defaultOutfit: 'chef', pose: 'cook', lighting: 'day' });
      } else {
        expect(state).toMatchObject({ defaultOutfit: 'casual-jacket', pose: 'stand' });
      }
      expect(resolveScene(atLocal(key, 15 * 60), SEED)).toMatchObject({
        defaultOutfit: 'casual-jacket',
        pose: 'stand',
        lighting: 'day',
      });
    }
  });

  it('is deterministic per (seed, date) and differs between seeds', () => {
    const sequence = (seed: string): string[] => days.map((key) => lunchLocationOf(seed, key));
    expect(sequence(SEED)).toEqual(sequence(SEED));
    expect(sequence('a1')).not.toEqual(sequence('a2'));
    const at = on(8, 12, 0);
    expect(resolveScene(at, SEED)).toEqual(resolveScene(new Date(at.getTime()), SEED));
  });

  it('picks the three lunch places and both afternoon places about equally often (A5)', () => {
    const counts: Record<string, number> = {};
    const afterKitchen: Record<string, number> = {};
    for (let i = 0; i < 3000; i++) {
      const key = addDays('2026-01-01', i);
      const lunch = lunchLocationOf(SEED, key);
      counts[lunch] = (counts[lunch] ?? 0) + 1;
      if (lunch === 'kitchen') {
        const next = afternoonLocationOf(SEED, key);
        afterKitchen[next] = (afterKitchen[next] ?? 0) + 1;
      }
    }
    for (const place of ['office', 'cafe', 'kitchen']) {
      expect(counts[place]).toBeGreaterThan(900);
      expect(counts[place]).toBeLessThan(1100);
    }
    const kitchenDays = counts.kitchen ?? 0;
    expect(afterKitchen.office).toBeGreaterThan(kitchenDays * 0.42);
    expect(afterKitchen.cafe).toBeGreaterThan(kitchenDays * 0.42);
  });
});

describe('scene times and lunch search (debug panel helpers)', () => {
  it('places every scene start on the given date', () => {
    for (const { scene } of SCENE_WINDOWS) {
      const at = sceneTimeOn('2026-12-04', scene, 10);
      expect(dayKeyOf(at)).toBe('2026-12-04');
      expect(resolveScene(at, SEED).scene).toBe(scene);
    }
    expect(sceneTimeOn('2026-12-04', 'sleep')).toEqual(on(4, 0, 20));
    expect(sceneTimeOn('2026-12-04', 'night-chill')).toEqual(on(4, 21, 0));
  });

  it('finds the next lunch at a place that has not ended yet', () => {
    expect(nextLunchAt(SEED, on(4, 9, 0), 'cafe')).toEqual(on(4, 11, 0));
    expect(nextLunchAt(SEED, on(4, 12, 59), 'cafe')).toEqual(on(4, 11, 0));
    expect(nextLunchAt(SEED, on(4, 13, 0), 'cafe')).toEqual(on(6, 11, 0));
    expect(nextLunchAt(SEED, on(4, 9, 0), 'office')).toEqual(on(5, 11, 0));
    expect(nextLunchAt(SEED, on(4, 9, 0), 'kitchen')).toEqual(on(8, 11, 0));
    expect(nextLunchAt(SEED, on(4, 9, 0), 'kitchen', 4)).toBeNull();
  });
});

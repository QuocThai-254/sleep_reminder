import { describe, expect, it } from 'vitest';
import type { SceneId } from '../contracts';
import { buildPlan, resolveScene, rngFor } from '.';

const on = (day: number, hours: number, minutes: number): Date =>
  new Date(2026, 11, day, hours, minutes);

describe('resolveScene: PROJECT §3 boundary minutes (AC1.1)', () => {
  it.each<[string, SceneId]>([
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
  ])('%s is %s', (time, scene) => {
    const [hours = NaN, minutes = NaN] = time.split(':').map(Number);
    expect(resolveScene(on(4, hours, minutes), 'seed').scene).toBe(scene);
  });

  it('lets night-chill span midnight (ADR-011)', () => {
    expect(resolveScene(on(4, 23, 0), 'seed')).toMatchObject({
      start: on(4, 21, 0),
      end: on(5, 0, 20),
      dayKey: '2026-12-04',
    });
    expect(resolveScene(on(5, 0, 10), 'seed')).toMatchObject({
      start: on(4, 21, 0),
      end: on(5, 0, 20),
      dayKey: '2026-12-05',
    });
  });

  it('uses fixed lines only in evening, night-chill and sleep (AC4.3)', () => {
    const oneTimePerScene: readonly [number, number][] = [
      [3, 40],
      [8, 10],
      [9, 40],
      [12, 40],
      [15, 40],
      [19, 40],
      [22, 40],
    ];
    const withLine = oneTimePerScene
      .map(([hours, minutes]) => resolveScene(on(4, hours, minutes), 'seed'))
      .filter((state) => state.fixedLine !== null)
      .map((state) => state.scene);
    expect(withLine.sort()).toEqual(['evening', 'night-chill', 'sleep']);
  });
});

describe('buildPlan', () => {
  const allOn = { morning: true, lunch: true, afternoon: true };

  it('numbers notifications YYYYMMDD * 10 + slot over consecutive local days', () => {
    const ids = buildPlan(on(31, 9, 0), 2, 'seed', allOn).map((n) => n.id);
    expect(ids).toEqual([
      202612311, 202612312, 202612313, 202612314, 202701011, 202701012, 202701013, 202701014,
    ]);
  });

  it('leaves out switched-off categories', () => {
    const plan = buildPlan(on(4, 9, 0), 1, 'seed', { ...allOn, afternoon: false });
    expect(plan.map((n) => n.category)).toEqual(['morning', 'lunch']);
  });
});

describe('rngFor', () => {
  it('is deterministic per parts and stays in [0, 1)', () => {
    const a = rngFor('seed', 'lunch-location', '2026-12-04');
    const b = rngFor('seed', 'lunch-location', '2026-12-04');
    const values = Array.from({ length: 1000 }, () => a());
    expect(Array.from({ length: 1000 }, () => b())).toEqual(values);
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(rngFor('seed', 'lunch-location', '2026-12-05')()).not.toBe(values[0]);
  });
});

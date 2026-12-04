/** @vitest-environment node */
import { describe, expect, it } from 'vitest';
import type { NotificationCategory, PlannedNotification } from '../contracts';
import { NOTIFICATION_CATEGORIES, PLAN_DAYS } from '../contracts';
import { MESSAGES, NOTIFICATION_TITLES } from '../content';
import { dayIndexOf, dayKeyOf, minuteOfDay } from './day';
import {
  afternoonMinutesOf,
  buildPlan,
  cycleOrder,
  drawIndexOf,
  messageIndexOf,
  notificationIdOf,
} from './planner';
import { rngFor, shuffle } from './rng';

const SEED = '0123456789abcdef0123456789abcdef';
const SEEDS = ['seed', SEED, 'ffffffffffffffffffffffffffffffff'];
const ALL_ON = { morning: true, lunch: true, afternoon: true };
const on = (day: number, hours: number, minutes: number): Date =>
  new Date(2026, 11, day, hours, minutes);
const hhmm = (d: Date): string =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Draw position of an item in its category's sequence, computed from the spec (ARCHITECTURE §6). */
const drawOf = (item: PlannedNotification): number =>
  item.category === 'afternoon'
    ? 2 * dayIndexOf(item.dayKey) + (item.slot - 3)
    : dayIndexOf(item.dayKey);

/** Every rule of PROJECT AC2.1–AC2.3 that a plan must keep, as a list of violations (empty = valid). */
function planProblems(plan: readonly PlannedNotification[]): string[] {
  const problems: string[] = [];
  const ids = new Set<number>();
  const byDay = new Map<string, PlannedNotification[]>();
  for (const item of plan) {
    const where = `${item.dayKey} slot ${item.slot}`;
    if (!/^\d{8}[1-4]$/.test(String(item.id))) problems.push(`${where}: id ${item.id} malformed`);
    if (item.id !== Number(item.dayKey.replaceAll('-', '')) * 10 + item.slot) {
      problems.push(`${where}: id ${item.id} does not encode the day and slot`);
    }
    if (ids.has(item.id)) problems.push(`${where}: duplicate id ${item.id}`);
    ids.add(item.id);
    if (dayKeyOf(item.at) !== item.dayKey) problems.push(`${where}: fires on another date`);
    const minute = minuteOfDay(item.at) + item.at.getSeconds() / 60;
    const expectedCategory = item.slot === 1 ? 'morning' : item.slot === 2 ? 'lunch' : 'afternoon';
    if (item.category !== expectedCategory) problems.push(`${where}: category ${item.category}`);
    if (item.slot === 1 && minute !== 8 * 60)
      problems.push(`${where}: morning at ${hhmm(item.at)}`);
    if (item.slot === 2 && minute !== 11 * 60) problems.push(`${where}: lunch at ${hhmm(item.at)}`);
    if (item.slot >= 3 && (minute < 13 * 60 || minute >= 18 * 60)) {
      problems.push(`${where}: afternoon at ${hhmm(item.at)}`);
    }
    if (item.title !== NOTIFICATION_TITLES[item.category]) problems.push(`${where}: title`);
    if (!MESSAGES[item.category].includes(item.body)) problems.push(`${where}: unknown text`);
    byDay.set(item.dayKey, [...(byDay.get(item.dayKey) ?? []), item]);
  }
  for (const [day, items] of byDay) {
    const [first, second] = items.filter((item) => item.category === 'afternoon');
    if (first && second) {
      const gap = (second.at.getTime() - first.at.getTime()) / 60_000;
      if (gap < 60) problems.push(`${day}: afternoon gap ${gap} min`);
      if (first.body === second.body) problems.push(`${day}: same afternoon text twice`);
    }
  }
  for (const category of NOTIFICATION_CATEGORIES) {
    const draws = plan
      .filter((item) => item.category === category)
      .sort((a, b) => drawOf(a) - drawOf(b));
    const cycles = new Map<number, Set<string>>();
    draws.forEach((item, i) => {
      const cycle = Math.floor(drawOf(item) / 50);
      const texts = cycles.get(cycle) ?? new Set<string>();
      if (texts.has(item.body)) problems.push(`${category} cycle ${cycle}: repeated text`);
      cycles.set(cycle, texts.add(item.body));
      const previous = draws[i - 1];
      if (previous && drawOf(previous) === drawOf(item) - 1 && previous.body === item.body) {
        problems.push(`${category} draw ${drawOf(item)}: same text as the draw before`);
      }
    });
  }
  return problems;
}

describe('buildPlan', () => {
  it('numbers notifications YYYYMMDD * 10 + slot over consecutive local days', () => {
    const ids = buildPlan(on(31, 9, 0), 2, SEED, ALL_ON).map((n) => n.id);
    expect(ids).toEqual([
      202612311, 202612312, 202612313, 202612314, 202701011, 202701012, 202701013, 202701014,
    ]);
    expect(notificationIdOf('2026-12-04', 3)).toBe(202612043);
  });

  it('lists every item of the first date, also the ones already past', () => {
    const plan = buildPlan(on(4, 23, 59), 1, SEED, ALL_ON);
    expect(plan.map((n) => n.slot)).toEqual([1, 2, 3, 4]);
    expect(plan.every((n) => n.dayKey === '2026-12-04')).toBe(true);
  });

  it('matches an independent reference for a known seed (ARCHITECTURE §6)', () => {
    const plan = buildPlan(on(4, 0, 0), 7, SEED, ALL_ON);
    const summary = Array.from({ length: 7 }, (_, day) => {
      const items = plan.slice(day * 4, day * 4 + 4);
      return items.map((n) => `${hhmm(n.at)} ${MESSAGES[n.category].indexOf(n.body)}`).join(' | ');
    });
    expect(summary).toEqual([
      '08:00 13 | 11:00 25 | 13:10 43 | 15:07 37',
      '08:00 33 | 11:00 44 | 14:20 7 | 16:05 23',
      '08:00 27 | 11:00 45 | 14:58 4 | 17:04 31',
      '08:00 22 | 11:00 8 | 15:47 11 | 16:57 1',
      '08:00 4 | 11:00 49 | 14:55 18 | 16:30 22',
      '08:00 26 | 11:00 46 | 14:51 16 | 16:51 6',
      '08:00 7 | 11:00 26 | 13:03 28 | 14:35 40',
    ]);
  });

  it('keeps every rule for a year, for several seeds (AC2.1, AC2.3)', () => {
    for (const seed of SEEDS) {
      const plan = buildPlan(on(4, 10, 0), 365, seed, ALL_ON);
      expect(plan).toHaveLength(365 * 4);
      expect(planProblems(plan)).toEqual([]);
    }
  });

  it('uses every message exactly once in each complete cycle of 50 draws', () => {
    // Days 350–699 hold the complete morning and lunch cycles 7–13 and afternoon cycles 14–27.
    const plan = buildPlan(new Date(2026, 0, 1 + 350), 350, SEED, ALL_ON);
    for (const category of NOTIFICATION_CATEGORIES) {
      const cycles = new Map<number, string[]>();
      for (const item of plan.filter((n) => n.category === category)) {
        const cycle = Math.floor(drawOf(item) / 50);
        cycles.set(cycle, [...(cycles.get(cycle) ?? []), item.body]);
      }
      expect(cycles.size).toBe(category === 'afternoon' ? 14 : 7);
      for (const texts of cycles.values()) {
        expect([...texts].sort()).toEqual([...MESSAGES[category]].sort());
      }
    }
  });

  it('is deterministic per (seed, date): rebuilding from another day gives the same items', () => {
    const early = buildPlan(on(1, 7, 0), PLAN_DAYS, SEED, ALL_ON);
    const later = buildPlan(on(10, 21, 30), PLAN_DAYS, SEED, ALL_ON);
    expect(buildPlan(on(1, 7, 0), PLAN_DAYS, SEED, ALL_ON)).toEqual(early);
    expect(later.slice(0, (PLAN_DAYS - 9) * 4)).toEqual(early.slice(9 * 4));
    const other = buildPlan(on(1, 7, 0), PLAN_DAYS, 'another-seed', ALL_ON);
    expect(other.map((n) => n.body)).not.toEqual(early.map((n) => n.body));
  });

  it('leaves out switched-off categories; a missing switch counts as on', () => {
    const noAfternoon = buildPlan(on(4, 9, 0), 2, SEED, { ...ALL_ON, afternoon: false });
    expect(noAfternoon.map((n) => n.category)).toEqual(['morning', 'lunch', 'morning', 'lunch']);
    expect(
      buildPlan(on(4, 9, 0), 3, SEED, { morning: false, lunch: false, afternoon: false }),
    ).toEqual([]);
    const partial = { morning: false } as unknown as typeof ALL_ON;
    expect(buildPlan(on(4, 9, 0), 1, SEED, partial).map((n) => n.slot)).toEqual([2, 3, 4]);
  });

  it('builds nothing for 0 days and rejects a bad day count', () => {
    expect(buildPlan(on(4, 9, 0), 0, SEED, ALL_ON)).toEqual([]);
    for (const days of [-1, 1.5, Number.NaN]) {
      expect(() => buildPlan(on(4, 9, 0), days, SEED, ALL_ON)).toThrow(RangeError);
    }
  });
});

describe('planProblems (negative controls: the checker catches broken plans)', () => {
  const good = buildPlan(on(4, 0, 0), 60, SEED, ALL_ON);
  const broken = (change: (plan: PlannedNotification[]) => void): string[] => {
    const plan = good.map((item) => ({ ...item, at: new Date(item.at.getTime()) }));
    change(plan);
    return planProblems(plan);
  };
  const afternoonOf = (plan: PlannedNotification[], day: number): PlannedNotification[] =>
    plan.filter((n) => n.category === 'afternoon').slice(day * 2, day * 2 + 2);

  it('accepts the real plan', () => {
    expect(planProblems(good)).toEqual([]);
  });

  it.each<[string, (plan: PlannedNotification[]) => void, RegExp]>([
    [
      'afternoon notifications 30 minutes apart',
      (plan) => {
        const [first, second] = afternoonOf(plan, 3);
        if (first && second) second.at = new Date(first.at.getTime() + 30 * 60_000);
      },
      /afternoon gap 30 min/,
    ],
    [
      'an afternoon notification at 18:00',
      (plan) => {
        const [, second] = afternoonOf(plan, 5);
        second?.at.setHours(18, 0);
      },
      /afternoon at 18:00/,
    ],
    ['a morning at 08:01', (plan) => plan[0]?.at.setMinutes(1), /morning at 08:01/],
    [
      'the same afternoon text twice in a day',
      (plan) => {
        const [first, second] = afternoonOf(plan, 7);
        if (first && second) second.body = first.body;
      },
      /same afternoon text twice/,
    ],
    [
      'a text repeated inside a cycle',
      (plan) => {
        const mornings = plan.filter((n) => n.category === 'morning');
        const [a, b] = [mornings[20], mornings[40]];
        if (a && b) b.body = a.body;
      },
      /morning cycle \d+: repeated text/,
    ],
    [
      'the same text on two consecutive days',
      (plan) => {
        const lunches = plan.filter((n) => n.category === 'lunch');
        const [a, b] = [lunches[10], lunches[11]];
        if (a && b) b.body = a.body;
      },
      /same text as the draw before/,
    ],
    ['a malformed id', (plan) => plan[2] && (plan[2].id = 12345), /id 12345 malformed/],
    ['a text from another category', (plan) => plan[1] && (plan[1].body = 'x'), /unknown text/],
  ])('flags %s', (_name, change, problem) => {
    expect(broken(change).join('\n')).toMatch(problem);
  });
});

describe('afternoon times and the message cycle', () => {
  it('draws whole minutes in [13:00, 18:00) at least 60 min apart', () => {
    for (let i = 0; i < 2000; i++) {
      const [early, late] = afternoonMinutesOf(SEED, `d${i}`);
      expect(early).toBeGreaterThanOrEqual(13 * 60);
      expect(late).toBeLessThan(18 * 60);
      expect(late - early).toBeGreaterThanOrEqual(60);
      expect(Number.isInteger(early) && Number.isInteger(late)).toBe(true);
    }
  });

  it('puts both afternoon draws of a day in the same cycle', () => {
    for (const key of ['2026-01-25', '2026-02-19', '2026-12-04']) {
      expect(Math.floor(drawIndexOf(key, 3) / 50)).toBe(Math.floor(drawIndexOf(key, 4) / 50));
    }
    expect(drawIndexOf('2026-12-04', 1)).toBe(337);
    expect(drawIndexOf('2026-12-04', 4)).toBe(675);
  });

  it('swaps the first two messages exactly when a cycle would repeat the last one before it', () => {
    let swaps = 0;
    for (const category of NOTIFICATION_CATEGORIES) {
      for (let cycle = -200; cycle <= 200; cycle++) {
        const raw = shuffle(
          Array.from({ length: 50 }, (_, i) => i),
          rngFor(SEED, category, 'cycle', String(cycle)),
        );
        const previousRaw = shuffle(
          Array.from({ length: 50 }, (_, i) => i),
          rngFor(SEED, category, 'cycle', String(cycle - 1)),
        );
        const order = cycleOrder(SEED, category, cycle);
        if (raw[0] === previousRaw[49]) {
          swaps += 1;
          expect(order).toEqual([raw[1], raw[0], ...raw.slice(2)]);
        } else {
          expect(order).toEqual(raw);
        }
        expect(order[0]).not.toBe(cycleOrder(SEED, category, cycle - 1)[49]);
      }
    }
    // The boundary rule is really exercised (about 1 in 50 boundaries).
    expect(swaps).toBeGreaterThan(5);
  });

  it('indexes draws before 2026 too', () => {
    const category: NotificationCategory = 'morning';
    expect(messageIndexOf(SEED, category, -1)).toBe(cycleOrder(SEED, category, -1)[49]);
    expect(messageIndexOf(SEED, category, -50)).toBe(cycleOrder(SEED, category, -1)[0]);
  });
});

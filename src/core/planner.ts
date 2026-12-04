/**
 * The notification plan (PROJECT F2, ARCHITECTURE §6): fixed morning and lunch times, two seeded
 * afternoon times at least an hour apart, and messages drawn from a seeded no-repeat cycle per category.
 * Everything is a function of (install seed, local date), so every rebuild yields the same items.
 */
import type {
  DayKey,
  NotificationCategory,
  NotificationPrefs,
  NotificationSlot,
  PlannedNotification,
} from '../contracts';
import { MESSAGES, NOTIFICATION_TITLES } from '../content';
import { addDays, atLocal, dayIndexOf, dayKeyOf } from './day';
import { randomIndex, rngFor, shuffle } from './rng';

/** 08:00, in minutes after local midnight. */
export const MORNING_MINUTE = 8 * 60;
/** 11:00, in minutes after local midnight. */
export const LUNCH_MINUTE = 11 * 60;
/** 13:00: the afternoon notifications fall in [13:00, 18:00). */
export const AFTERNOON_FROM = 13 * 60;
/** Minimum distance between the two afternoon notifications, in minutes (AC2.1). */
export const AFTERNOON_MIN_GAP = 60;
/** `x` and `y` are whole minutes in [0, 240) (ARCHITECTURE §6). */
const AFTERNOON_SPREAD = 240;

/** The four daily slots in time order: 1 morning, 2 lunch, 3 and 4 afternoon. */
export const SLOTS: readonly { slot: NotificationSlot; category: NotificationCategory }[] = [
  { slot: 1, category: 'morning' },
  { slot: 2, category: 'lunch' },
  { slot: 3, category: 'afternoon' },
  { slot: 4, category: 'afternoon' },
];

const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Notification id: `YYYYMMDD * 10 + slot`, e.g. 2026-12-04 slot 3 → 202612043 (contract, never change). */
export function notificationIdOf(dayKey: DayKey, slot: NotificationSlot): number {
  return Number(dayKey.replaceAll('-', '')) * 10 + slot;
}

/**
 * Minutes after midnight of the two afternoon notifications of `dayKey`:
 * 13:00 + min(x, y) and 13:00 + max(x, y) + 60, so both are in [13:00, 18:00) and ≥ 60 min apart.
 */
export function afternoonMinutesOf(seed: string, dayKey: DayKey): [number, number] {
  const rand = rngFor(seed, 'afternoon-times', dayKey);
  const x = randomIndex(rand, AFTERNOON_SPREAD);
  const y = randomIndex(rand, AFTERNOON_SPREAD);
  return [AFTERNOON_FROM + Math.min(x, y), AFTERNOON_FROM + Math.max(x, y) + AFTERNOON_MIN_GAP];
}

/**
 * Position of a slot's draw in its category's endless sequence: the day index (days since 2026-01-01)
 * for morning and lunch, `2 * dayIndex + (slot - 3)` for the two afternoon draws.
 */
export function drawIndexOf(dayKey: DayKey, slot: NotificationSlot): number {
  const day = dayIndexOf(dayKey);
  return slot >= 3 ? 2 * day + (slot - 3) : day;
}

function shuffledCycle(seed: string, category: NotificationCategory, cycle: number): number[] {
  const indices = Array.from({ length: MESSAGES[category].length }, (_, i) => i);
  return shuffle(indices, rngFor(seed, category, 'cycle', String(cycle)));
}

/**
 * Message order of one cycle of `MESSAGES[category].length` draws: a seeded Fisher–Yates permutation,
 * with its first two entries swapped when it would start with the previous cycle's last message.
 */
export function cycleOrder(seed: string, category: NotificationCategory, cycle: number): number[] {
  const order = shuffledCycle(seed, category, cycle);
  const previous = shuffledCycle(seed, category, cycle - 1);
  if (order.length > 1 && order[0] === previous[previous.length - 1]) {
    const first = order[0] as number;
    order[0] = order[1] as number;
    order[1] = first;
  }
  return order;
}

/** Index into `MESSAGES[category]` of draw `k`. */
export function messageIndexOf(seed: string, category: NotificationCategory, k: number): number {
  const size = MESSAGES[category].length;
  return cycleOrder(seed, category, Math.floor(k / size))[mod(k, size)] as number;
}

/**
 * The notifications of `days` consecutive local dates, starting with the date of `from`, in time order.
 * Every item of those dates is listed, including the ones of the first date that are already past:
 * notifiers decide what to schedule or fire. Categories switched off in `prefs` are left out (a missing
 * switch counts as on).
 */
export function buildPlan(
  from: Date,
  days: number,
  seed: string,
  prefs: NotificationPrefs,
): PlannedNotification[] {
  if (!Number.isInteger(days) || days < 0) {
    throw new RangeError(`days must be a whole number >= 0, got ${days}.`);
  }
  const plan: PlannedNotification[] = [];
  const firstDay = dayKeyOf(from);
  for (let offset = 0; offset < days; offset++) {
    const dayKey = addDays(firstDay, offset);
    const [early, late] = afternoonMinutesOf(seed, dayKey);
    const minutes: Record<NotificationSlot, number> = {
      1: MORNING_MINUTE,
      2: LUNCH_MINUTE,
      3: early,
      4: late,
    };
    for (const { slot, category } of SLOTS) {
      if (prefs[category] === false) continue;
      const pool = MESSAGES[category];
      plan.push({
        id: notificationIdOf(dayKey, slot),
        category,
        slot,
        dayKey,
        at: atLocal(dayKey, minutes[slot]),
        title: NOTIFICATION_TITLES[category],
        body: pool[messageIndexOf(seed, category, drawIndexOf(dayKey, slot))] as string,
      });
    }
  }
  return plan;
}

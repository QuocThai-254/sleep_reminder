/**
 * STUB written by session 01; owner: session 04 (T10, T11, T13, T14).
 * Done: `createClock` (./clock.ts), `rngFor` (./rng.ts), the day helpers (./day.ts) (T10) and the scene
 * timeline with the seeded daily locations (./schedule.ts, T11). Still stubs: the afternoon notifications
 * have fixed times and every message pool uses its first message; the reactions follow the zone only.
 */
import type {
  InteractionDecision,
  InteractionEvent,
  NotificationCategory,
  NotificationPrefs,
  NotificationSlot,
  PlannedNotification,
  ReactionId,
  SceneState,
  ZoneId,
} from '../contracts';
import { MESSAGES, NOTIFICATION_TITLES, REACTION_LINES } from '../content';
import { dayKeyOf } from './day';

export { createClock } from './clock';

export {
  CYCLE_EPOCH,
  MINUTES_PER_DAY,
  addDays,
  atLocal,
  dayIndexOf,
  dayKeyOf,
  formatClockTime,
  formatLocalDateTime,
  minuteOfDay,
  parseDayKey,
  parseLocalDateTime,
  startOfLocalDay,
} from './day';
export { pick, randomIndex, rngFor, shuffle } from './rng';

export {
  AFTERNOON_LOCATIONS,
  LUNCH_LOCATIONS,
  SCENE_WINDOWS,
  afternoonLocationOf,
  lunchLocationOf,
  nextLunchAt,
  resolveScene,
  sceneTimeOn,
} from './schedule';
export type { AfternoonLocation, LunchLocation, SceneWindow } from './schedule';

const SLOTS: readonly {
  slot: NotificationSlot;
  category: NotificationCategory;
  hour: number;
  minute: number;
}[] = [
  { slot: 1, category: 'morning', hour: 8, minute: 0 },
  { slot: 2, category: 'lunch', hour: 11, minute: 0 },
  { slot: 3, category: 'afternoon', hour: 14, minute: 0 },
  { slot: 4, category: 'afternoon', hour: 16, minute: 0 },
];

/** Plan for `days` local dates starting with the date of `from`. The stub ignores `seed`. */
export function buildPlan(
  from: Date,
  days: number,
  _seed: string,
  prefs: NotificationPrefs,
): PlannedNotification[] {
  const plan: PlannedNotification[] = [];
  for (let day = 0; day < days; day++) {
    for (const { slot, category, hour, minute } of SLOTS) {
      if (!prefs[category]) continue;
      const at = new Date(from.getFullYear(), from.getMonth(), from.getDate() + day, hour, minute);
      const dayKey = dayKeyOf(at);
      plan.push({
        id: Number(dayKey.replaceAll('-', '')) * 10 + slot,
        category,
        slot,
        dayKey,
        at,
        title: NOTIFICATION_TITLES[category],
        body: MESSAGES[category][0] ?? '',
      });
    }
  }
  return plan;
}

const ZONE_REACTIONS: Record<ZoneId, ReactionId> = {
  head: 'happy-squint',
  face: 'blush',
  body: 'giggle',
  'hand-left': 'high-five',
  'hand-right': 'wave',
  feet: 'hop',
};

/** Reaction and line for an interaction; fixed scene lines win (PROJECT AC4.3). */
export function decideInteraction(
  state: SceneState,
  e: InteractionEvent,
  rand: () => number,
): InteractionDecision {
  if (state.scene === 'sleep') {
    return { reaction: rand() < 0.5 ? 'turn-over' : 'sleep-mumble', line: state.fixedLine };
  }
  const reaction: ReactionId = e.zone === null ? 'dizzy-stars' : ZONE_REACTIONS[e.zone];
  if (state.fixedLine !== null) return { reaction, line: state.fixedLine };
  const pool = REACTION_LINES[reaction];
  return { reaction, line: pool[Math.floor(rand() * pool.length)] ?? null };
}

/**
 * STUB written by session 01; owner: session 04 (T10, T11, T13, T14).
 * Done: `createClock` (./clock.ts), `rngFor` (./rng.ts), the day helpers (./day.ts) (T10) and the scene
 * timeline with the seeded daily locations (./schedule.ts, T11), the notification planner (./planner.ts,
 * T13). Still a stub: the reactions follow the zone only.
 */
import type {
  InteractionDecision,
  InteractionEvent,
  ReactionId,
  SceneState,
  ZoneId,
} from '../contracts';
import { REACTION_LINES } from '../content';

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

export {
  AFTERNOON_FROM,
  AFTERNOON_MIN_GAP,
  LUNCH_MINUTE,
  MORNING_MINUTE,
  SLOTS,
  afternoonMinutesOf,
  buildPlan,
  cycleOrder,
  drawIndexOf,
  messageIndexOf,
  notificationIdOf,
} from './planner';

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

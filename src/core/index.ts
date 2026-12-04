/**
 * Core (session 04): pure logic for the clock, seeded randomness, local day keys, the daily scene
 * timeline, the notification planner and the interaction rules (ARCHITECTURE §3, §6). No DOM and no
 * platform access; only `createClock` reads the system time (AGENTS.md §4).
 */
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
export { decideInteraction, reactionFor } from './interactions';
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

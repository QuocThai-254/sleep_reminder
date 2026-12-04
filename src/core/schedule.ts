/**
 * The daily timeline (PROJECT §3, ARCHITECTURE §6): which scene, place, light, pose and outfit belong to
 * an instant, with the seeded daily lunch and afternoon locations.
 */
import type {
  DayKey,
  LightingId,
  LocationId,
  OutfitId,
  PoseId,
  SceneId,
  SceneState,
} from '../contracts';
import { FIXED_LINES } from '../content';
import { MINUTES_PER_DAY, addDays, atLocal, dayKeyOf, minuteOfDay } from './day';
import { pick, rngFor } from './rng';

/** Lunch places, in the order of the seeded pick (ARCHITECTURE §6). */
export const LUNCH_LOCATIONS = ['office', 'cafe', 'kitchen'] as const;
export type LunchLocation = (typeof LUNCH_LOCATIONS)[number];
/** Afternoon places, in the order of the seeded pick after a kitchen lunch. */
export const AFTERNOON_LOCATIONS = ['office', 'cafe'] as const;
export type AfternoonLocation = (typeof AFTERNOON_LOCATIONS)[number];

export interface SceneWindow {
  scene: SceneId;
  /** Start, in minutes after local midnight (inclusive). */
  from: number;
  /** End, in minutes after local midnight (exclusive); night-chill ends at 00:20 of the next day. */
  to: number;
}

/**
 * The rows of PROJECT §3 in time order. The owner's 21:00–24:00 night-chill also covers 00:00–00:20,
 * the gap before the 00:20 sleep (ADR-011).
 */
export const SCENE_WINDOWS: readonly SceneWindow[] = Object.freeze([
  { scene: 'sleep', from: 20, to: 8 * 60 },
  { scene: 'wake-up', from: 8 * 60, to: 8 * 60 + 30 },
  { scene: 'morning', from: 8 * 60 + 30, to: 11 * 60 },
  { scene: 'lunch', from: 11 * 60, to: 13 * 60 },
  { scene: 'afternoon', from: 13 * 60, to: 18 * 60 },
  { scene: 'evening', from: 18 * 60, to: 21 * 60 },
  { scene: 'night-chill', from: 21 * 60, to: MINUTES_PER_DAY + 20 },
] as const satisfies readonly SceneWindow[]);

const windowOf = (scene: SceneId): SceneWindow =>
  SCENE_WINDOWS.find((row) => row.scene === scene) as SceneWindow;
const LUNCH = windowOf('lunch');
/** Minutes after midnight that still belong to the previous evening's night-chill. */
const NIGHT_CHILL_TAIL = windowOf('night-chill').to - MINUTES_PER_DAY;

/** Seeded lunch place of a local date: uniform over office, cafe and kitchen (AC1.3). */
export function lunchLocationOf(seed: string, dayKey: DayKey): LunchLocation {
  return pick(LUNCH_LOCATIONS, rngFor(seed, 'lunch-location', dayKey));
}

/** Afternoon place: the lunch place when it is office or cafe, otherwise a seeded pick of the two. */
export function afternoonLocationOf(seed: string, dayKey: DayKey): AfternoonLocation {
  const lunch = lunchLocationOf(seed, dayKey);
  return lunch === 'kitchen'
    ? pick(AFTERNOON_LOCATIONS, rngFor(seed, 'afternoon-location', dayKey))
    : lunch;
}

interface Look {
  location: LocationId;
  lighting: LightingId;
  pose: PoseId;
  outfit: OutfitId;
  fixedLine: string | null;
}

function lookOf(scene: SceneId, seed: string, dayKey: DayKey): Look {
  switch (scene) {
    case 'sleep':
      return {
        location: 'bedroom',
        lighting: 'dark',
        pose: 'lie-sleep',
        outfit: 'pajamas',
        fixedLine: FIXED_LINES.sleep,
      };
    case 'wake-up':
      return {
        location: 'bedroom',
        lighting: 'morning',
        pose: 'sleepy',
        outfit: 'pajamas',
        fixedLine: null,
      };
    case 'morning':
      return {
        location: 'street-morning',
        lighting: 'morning',
        pose: 'stand',
        outfit: 'hoodie',
        fixedLine: null,
      };
    case 'lunch': {
      const location = lunchLocationOf(seed, dayKey);
      // Cooking at home: chef outfit with the chef hat and the stirring idle (AC1.4).
      return location === 'kitchen'
        ? { location, lighting: 'day', pose: 'cook', outfit: 'chef', fixedLine: null }
        : { location, lighting: 'day', pose: 'stand', outfit: 'casual-jacket', fixedLine: null };
    }
    case 'afternoon':
      return {
        location: afternoonLocationOf(seed, dayKey),
        lighting: 'day',
        pose: 'stand',
        outfit: 'casual-jacket',
        fixedLine: null,
      };
    case 'evening':
      return {
        location: 'night-food-street',
        lighting: 'night',
        pose: 'stand',
        outfit: 'casual-jacket',
        fixedLine: FIXED_LINES.evening,
      };
    case 'night-chill':
      return {
        location: 'bedroom',
        lighting: 'night-lamp',
        pose: 'sit-laptop',
        outfit: 'pajamas',
        fixedLine: FIXED_LINES.nightChill,
      };
  }
}

/**
 * The scene at `now` (PROJECT §3; start inclusive, end exclusive), with the daily choices of `seed`
 * for the local date of `now`.
 */
export function resolveScene(now: Date, seed: string): SceneState {
  const dayKey = dayKeyOf(now);
  const minute = minuteOfDay(now);
  const nightTail = minute < NIGHT_CHILL_TAIL;
  const row = nightTail
    ? windowOf('night-chill')
    : (SCENE_WINDOWS.find((w) => minute >= w.from && minute < w.to) as SceneWindow);
  const startKey = nightTail ? addDays(dayKey, -1) : dayKey;
  const look = lookOf(row.scene, seed, dayKey);
  const start = atLocal(startKey, row.from);
  return {
    scene: row.scene,
    location: look.location,
    lighting: look.lighting,
    pose: look.pose,
    defaultOutfit: look.outfit,
    fixedLine: look.fixedLine,
    // A boundary inside a daylight-saving gap resolves after `now`; keep `start <= now`.
    start: start.getTime() > now.getTime() ? new Date(now.getTime()) : start,
    end: atLocal(startKey, row.to),
    dayKey,
  };
}

/** A local time inside `scene` on the date `dayKey`: its start plus `offsetMinutes`. */
export function sceneTimeOn(dayKey: DayKey, scene: SceneId, offsetMinutes = 0): Date {
  return atLocal(dayKey, windowOf(scene).from + offsetMinutes);
}

/**
 * Start of the next lunch at `location` that has not ended at `from`, searching at most `maxDays`
 * dates; `null` when none is found.
 */
export function nextLunchAt(
  seed: string,
  from: Date,
  location: LunchLocation,
  maxDays = 366,
): Date | null {
  let key = dayKeyOf(from);
  if (from.getTime() >= atLocal(key, LUNCH.to).getTime()) key = addDays(key, 1);
  for (let day = 0; day < maxDays; day++, key = addDays(key, 1)) {
    if (lunchLocationOf(seed, key) === location) return atLocal(key, LUNCH.from);
  }
  return null;
}

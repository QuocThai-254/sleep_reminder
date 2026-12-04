/**
 * STUB written by session 01; owner: session 04 (T10, T11, T13, T14).
 * Implements the PROJECT §3 time table WITHOUT daily randomness: lunch and afternoon are always at the
 * office, the afternoon notifications have fixed times and every message pool uses its first message.
 * `createClock` (./clock.ts) and `rngFor` already follow ARCHITECTURE §6.
 */
import type {
  DayKey,
  InteractionDecision,
  InteractionEvent,
  LightingId,
  LocationId,
  NotificationCategory,
  NotificationPrefs,
  NotificationSlot,
  OutfitId,
  PlannedNotification,
  PoseId,
  ReactionId,
  SceneId,
  SceneState,
  ZoneId,
} from '../contracts';
import { FIXED_LINES, MESSAGES, NOTIFICATION_TITLES, REACTION_LINES } from '../content';

export { createClock } from './clock';

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Local calendar date of `d` as `YYYY-MM-DD`. */
export function dayKeyOf(d: Date): DayKey {
  return `${String(d.getFullYear()).padStart(4, '0')}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** xmur3 string hash (ARCHITECTURE §6). */
function xmur3(text: string): () => number {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}

/** mulberry32 generator of numbers in [0, 1). */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeded generator: xmur3 of `parts.join('|')` feeding mulberry32 (ARCHITECTURE §6). */
export function rngFor(...parts: string[]): () => number {
  return mulberry32(xmur3(parts.join('|'))());
}

interface SceneLook {
  location: LocationId;
  lighting: LightingId;
  pose: PoseId;
  outfit: OutfitId;
  fixedLine: string | null;
}

const SCENE_LOOKS: Record<SceneId, SceneLook> = {
  sleep: {
    location: 'bedroom',
    lighting: 'dark',
    pose: 'lie-sleep',
    outfit: 'pajamas',
    fixedLine: FIXED_LINES.sleep,
  },
  'wake-up': {
    location: 'bedroom',
    lighting: 'morning',
    pose: 'sleepy',
    outfit: 'pajamas',
    fixedLine: null,
  },
  morning: {
    location: 'street-morning',
    lighting: 'morning',
    pose: 'stand',
    outfit: 'hoodie',
    fixedLine: null,
  },
  lunch: {
    location: 'office',
    lighting: 'day',
    pose: 'stand',
    outfit: 'casual-jacket',
    fixedLine: null,
  },
  afternoon: {
    location: 'office',
    lighting: 'day',
    pose: 'stand',
    outfit: 'casual-jacket',
    fixedLine: null,
  },
  evening: {
    location: 'night-food-street',
    lighting: 'night',
    pose: 'stand',
    outfit: 'casual-jacket',
    fixedLine: FIXED_LINES.evening,
  },
  'night-chill': {
    location: 'bedroom',
    lighting: 'night-lamp',
    pose: 'sit-laptop',
    outfit: 'pajamas',
    fixedLine: FIXED_LINES.nightChill,
  },
};

/** Day rows of PROJECT §3 as [scene, start minute, end minute) after local midnight. */
const DAY_ROWS: readonly (readonly [SceneId, number, number])[] = [
  ['sleep', 20, 8 * 60],
  ['wake-up', 8 * 60, 8 * 60 + 30],
  ['morning', 8 * 60 + 30, 11 * 60],
  ['lunch', 11 * 60, 13 * 60],
  ['afternoon', 13 * 60, 18 * 60],
  ['evening', 18 * 60, 21 * 60],
];

/** The scene at `now` (PROJECT §3; start inclusive, end exclusive). The stub ignores `seed`. */
export function resolveScene(now: Date, _seed: string): SceneState {
  const at = (dayOffset: number, minuteOfDay: number): Date =>
    new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + dayOffset,
      Math.floor(minuteOfDay / 60),
      minuteOfDay % 60,
    );
  const minute = now.getHours() * 60 + now.getMinutes();
  const row = DAY_ROWS.find(([, from, to]) => minute >= from && minute < to);
  // Night-chill spans midnight: 21:00 → 00:20 next day (ADR-011).
  const [scene, start, end] = row
    ? [row[0], at(0, row[1]), at(0, row[2])]
    : minute < 20
      ? (['night-chill', at(-1, 21 * 60), at(0, 20)] as const)
      : (['night-chill', at(0, 21 * 60), at(1, 20)] as const);
  const look = SCENE_LOOKS[scene];
  return {
    scene,
    location: look.location,
    lighting: look.lighting,
    pose: look.pose,
    defaultOutfit: look.outfit,
    fixedLine: look.fixedLine,
    start,
    end,
    dayKey: dayKeyOf(now),
  };
}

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

import type { OutfitId } from './outfit';
import type { DayKey } from './time';

/** Scenes of the daily timeline, in time order (PROJECT §3). */
export const SCENE_IDS = [
  'sleep',
  'wake-up',
  'morning',
  'lunch',
  'afternoon',
  'evening',
  'night-chill',
] as const;
export type SceneId = (typeof SCENE_IDS)[number];

/** Background places (PROJECT AC6.1). */
export const LOCATION_IDS = [
  'bedroom',
  'street-morning',
  'office',
  'cafe',
  'kitchen',
  'night-food-street',
] as const;
export type LocationId = (typeof LOCATION_IDS)[number];

/** Time-of-day variants of a location's lighting. */
export const LIGHTING_IDS = ['dark', 'morning', 'day', 'night', 'night-lamp'] as const;
export type LightingId = (typeof LIGHTING_IDS)[number];

/** Body arrangements of the character (PROJECT AC3.2). */
export const POSE_IDS = ['stand', 'sleepy', 'cook', 'sit-laptop', 'lie-sleep'] as const;
export type PoseId = (typeof POSE_IDS)[number];

/** What the stage shows at a given instant: one occurrence of a row of PROJECT §3. */
export interface SceneState {
  scene: SceneId;
  location: LocationId;
  lighting: LightingId;
  pose: PoseId;
  /** Outfit when no wardrobe override is active. */
  defaultOutfit: OutfitId;
  /** Verbatim line replacing reaction lines (evening, night-chill, sleep); otherwise `null`. */
  fixedLine: string | null;
  /** Start of this occurrence (inclusive), absolute local instant. */
  start: Date;
  /** End of this occurrence (exclusive), absolute local instant. */
  end: Date;
  /** Local date of `now`, used for daily random choices. */
  dayKey: DayKey;
}

/**
 * Background catalogue (session 03): the raster backgrounds, their measured geometry from
 * `src/assets/scenes/scenes.json` and the background shown for a (location, lighting) pair.
 * All coordinates are fractions of the 1024 × 1536 background image ("board"): x of its width, y of its
 * height. The board covers the stage and is centred, so `safeArea` is what stays visible from 9:16 to 9:21.
 */
import type { LightingId, LocationId } from '../contracts';
import scenesFile from '../assets/scenes/scenes.json';

export const BACKGROUND_IDS = [
  'bedroom-morning',
  'bedroom-night-lamp',
  'bedroom-dark',
  'street-morning',
  'office',
  'cafe',
  'kitchen',
  'night-food-street',
] as const;
export type BackgroundId = (typeof BACKGROUND_IDS)[number];

export interface Point {
  x: number;
  y: number;
}

/** Inner radius `r` of the blank clock face is a fraction of the board width; `ink` colours the hands. */
export interface ClockSpot extends Point {
  r: number;
  ink: string;
}

/** Standing spot on the floor line; `scale` is the character slot height there (fraction of the board height). */
export interface FloorSpot extends Point {
  scale: number;
}

/** Mattress top: x0–x1 along its front edge, `back` and `edge` (front-top edge) on the y axis. */
export interface BedSpot {
  x0: number;
  x1: number;
  back: number;
  edge: number;
  /** Where he sits cross-legged (centre x) and the slot height. */
  sit: { x: number; scale: number };
  /** Left end of the lying figure (pillow side, next to the headboard post) and the slot height. */
  lie: { left: number; scale: number };
}

/** Back edge of the counter top; the counter in front of it is the `file` foreground crop. */
export interface CounterSpot {
  y: number;
  file: string;
}

/**
 * One ambient overlay. Required fields depend on `kind` (checked by `fxProblems`):
 * rectangle kinds use x, y, w, h; glows x, y, r; beams (a soft fan of light from the apex x, y) angle
 * (degrees from straight down, positive to the right), spread (degrees) and length h; bulbs `points` and r.
 * A cyclist rides inside the rectangle x, y, w, h along a perspective line: `points` are the ground point
 * where the sprite `file` is `size` high (fraction of the board height) and the vanishing point.
 * Leaves sway over the rectangle x, y, w, h in the `shade` colour (`r g b`, multiplied), only where the
 * light map `file` (alpha = lit) lets them through; `size` is the twig length (board-width fraction).
 */
export interface FxSpec {
  kind: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  r?: number;
  n?: number;
  angle?: number;
  spread?: number;
  tone?: string;
  mode?: string;
  opacity?: number;
  delay?: number;
  points?: readonly Point[];
  file?: string;
  size?: number;
  shade?: string;
}

export interface BackgroundMeta {
  file: string;
  /** Main light source (window, sun, lamp) for the time-of-day tints. */
  light: Point;
  clock: ClockSpot;
  floor: FloorSpot;
  bed?: BedSpot;
  counter?: CounterSpot;
  fx: readonly FxSpec[];
}

export interface ScenesFile {
  version: number;
  image: { width: number; height: number };
  /** Board x range that stays visible on every supported phone (9:16 to 9:21). */
  safeArea: { x0: number; x1: number };
  backgrounds: Record<BackgroundId, BackgroundMeta>;
}

/** The metadata, type-checked against the interfaces above at compile time. */
export const SCENES: ScenesFile = scenesFile;
export const BACKGROUNDS: Readonly<Record<BackgroundId, BackgroundMeta>> = SCENES.backgrounds;

/** Width / height of the board (and of the character slot, 400 × 600). */
export const BOARD_ASPECT = SCENES.image.width / SCENES.image.height;

// Bundled URLs of every scene image; nothing is fetched until an image element uses one. `?no-inline`
// keeps the small light maps out of the code bundle (Vite would inline files under 4 KB as base64).
const IMAGE_URLS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../assets/scenes/*.webp', {
      eager: true,
      import: 'default',
      query: '?no-inline',
    }),
  ).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url]),
);

/** URL of a scene image by file name; `null` when the file does not exist. */
export function imageUrl(file: string): string | null {
  return IMAGE_URLS[file] ?? null;
}

/** The lighting each background was painted in. */
export const NATIVE_LIGHTING: Readonly<Record<BackgroundId, LightingId>> = {
  'bedroom-morning': 'morning',
  'bedroom-night-lamp': 'night-lamp',
  'bedroom-dark': 'dark',
  'street-morning': 'morning',
  office: 'day',
  cafe: 'day',
  kitchen: 'day',
  'night-food-street': 'night',
};

/** English description for assistive technology. */
export const BACKGROUND_LABELS: Readonly<Record<BackgroundId, string>> = {
  'bedroom-morning': 'Bedroom in the morning sun',
  'bedroom-night-lamp': 'Bedroom at night with the lamp on',
  'bedroom-dark': 'Dark bedroom in the moonlight',
  'street-morning': 'Quiet street in the morning',
  office: 'Office',
  cafe: 'Café',
  kitchen: 'Home kitchen',
  'night-food-street': 'Night street-food stall',
};

/**
 * Background for a place and light. The bedroom has one painting per lighting (the same room); the
 * other places have one painting, re-lit with a CSS tint when the lighting differs from `NATIVE_LIGHTING`.
 */
export function backgroundFor(location: LocationId, lighting: LightingId): BackgroundId {
  if (location !== 'bedroom') return location;
  switch (lighting) {
    case 'dark':
      return 'bedroom-dark';
    case 'night':
    case 'night-lamp':
      return 'bedroom-night-lamp';
    case 'morning':
    case 'day':
      return 'bedroom-morning';
  }
}

const RECT_KINDS = [
  'stars',
  'motes',
  'petals',
  'birds',
  'clouds',
  'screen',
  'steam',
  'traffic',
  'sweep',
  'leaves',
  'cyclist',
];
const KNOWN_KINDS = new Set(['glow', 'beam', 'bulbs', ...RECT_KINDS]);
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** Problems of one overlay spec (empty when valid). */
export function fxProblems(fx: FxSpec): string[] {
  const problems: string[] = [];
  const need = (...keys: (keyof FxSpec)[]): void => {
    for (const key of keys) if (!finite(fx[key])) problems.push(`${fx.kind}: "${key}" missing`);
  };
  if (!KNOWN_KINDS.has(fx.kind)) problems.push(`unknown kind "${fx.kind}"`);
  else if (fx.kind === 'glow') need('x', 'y', 'r');
  else if (fx.kind === 'beam') need('x', 'y', 'angle', 'spread', 'h');
  else if (fx.kind === 'bulbs') {
    need('r');
    if (!fx.points?.length) problems.push('bulbs: "points" missing');
  } else need('x', 'y', 'w', 'h');
  if (fx.kind === 'cyclist') {
    need('size');
    if (fx.points?.length !== 2)
      problems.push('cyclist: "points" needs the ground point and the vanishing point');
  }
  if ((fx.kind === 'cyclist' || fx.kind === 'leaves') && !fx.file)
    problems.push(`${fx.kind}: "file" missing`);
  if (fx.file !== undefined && !imageUrl(fx.file))
    problems.push(`${fx.kind}: image "${fx.file}" not found`);
  if (fx.shade !== undefined && !/^\d{1,3} \d{1,3} \d{1,3}$/.test(fx.shade))
    problems.push(`${fx.kind}: "shade" must be "r g b"`);
  return problems;
}

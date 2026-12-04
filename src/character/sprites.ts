/**
 * Sprite metadata (src/assets/character/sprites.json, docs/art/CHARACTER.md): every raster sprite is
 * placed in the character viewBox (0 0 400 600, ground contact at 200,590) with its face anchors and
 * hit-zone polygons, so poses, outfits and variants swap without the figure jumping.
 */
import type { OutfitId, PoseId, ZoneId } from '../contracts';
import { OUTFIT_IDS, POSE_IDS } from '../contracts';
import sheet from '../assets/character/sprites.json';

export type Point = readonly [number, number];

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SpriteAnchors {
  headTop: Point;
  /** Screen-left eye first. */
  eyes: readonly [Point, Point];
  cheeks: readonly [Point, Point];
  mouth: Point;
  /** The character's right hand (screen left) first. */
  hands: readonly [Point, Point];
  /** Centre of the pot rim (cook). */
  pot?: Point;
  /** Centre of the laptop (sit-laptop). */
  laptop?: Point;
}

interface SpriteCommon {
  id: string;
  pose: PoseId;
  outfit: OutfitId;
  /** `base`, a whole-figure variant (`wave`, `stir`, …) or a patch kind (`blink`, `type`, …). */
  variant: string;
  /** File name relative to src/assets/character/. */
  file: string;
  /** Pixel size of the file. */
  size: Point;
  /** Where the file goes in the character viewBox. */
  place: Box;
}

export interface FullSprite extends SpriteCommon {
  layer: 'full';
  anchors: SpriteAnchors;
  zones: Record<ZoneId, readonly Point[]>;
}

/** A small image drawn over its base sprite (closed eyes, a glance, typing hands). */
export interface PatchSprite extends SpriteCommon {
  layer: 'patch';
  base: string;
}

export type Sprite = FullSprite | PatchSprite;

export interface SpriteSheet {
  version: number;
  viewBox: readonly [number, number, number, number];
  ground: Point;
  pxPerUnit: number;
  sprites: readonly Sprite[];
  thumbnails: { place: Box; size: Point; file: string };
}

export const SHEET = sheet as unknown as SpriteSheet;

const URLS = import.meta.glob<string>('../assets/character/**/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** URL of a file listed in the sheet (relative to src/assets/character/). */
export function assetUrl(file: string): string {
  const url = URLS[`../assets/character/${file}`];
  if (url === undefined) throw new Error(`Missing character asset: ${file}`);
  return url;
}

/** Longest wait for a decode; a slow or broken image then counts as loaded. */
const DECODE_TIMEOUT_MS = 3000;

/**
 * Starts loading `url` off screen with the given fetch priority and decodes it. `ready` resolves
 * once it is decoded, failed or after DECODE_TIMEOUT_MS; holding `image` keeps it in memory.
 */
export function loadImage(
  url: string,
  priority: 'high' | 'low',
): { image: HTMLImageElement; ready: Promise<void> } {
  const image = new Image();
  image.decoding = 'async';
  // Before `src`, so the request starts with this priority.
  image.setAttribute('fetchpriority', priority);
  image.src = url;
  const ready =
    typeof image.decode === 'function'
      ? Promise.race([
          image.decode().catch(() => undefined),
          new Promise<void>((resolve) => window.setTimeout(resolve, DECODE_TIMEOUT_MS)),
        ])
      : Promise.resolve();
  return { image, ready };
}

const FULL = SHEET.sprites.filter((sprite): sprite is FullSprite => sprite.layer === 'full');
const PATCHES = SHEET.sprites.filter((sprite): sprite is PatchSprite => sprite.layer === 'patch');

const baseKey = (pose: PoseId, outfit: OutfitId): string => `${pose}|${outfit}`;
const BASES = new Map(
  FULL.filter((sprite) => sprite.variant === 'base').map((sprite) => [
    baseKey(sprite.pose, sprite.outfit),
    sprite,
  ]),
);

/**
 * The outfit a pose always wears, or `null` when the pose has every outfit (ADR-018: wardrobe picks
 * show in `stand`; special poses keep their own outfit).
 */
export const POSE_OUTFIT: Readonly<Record<PoseId, OutfitId | null>> = Object.fromEntries(
  POSE_IDS.map((pose) => {
    const outfits = OUTFIT_IDS.filter((outfit) => BASES.has(baseKey(pose, outfit)));
    return [pose, outfits.length === OUTFIT_IDS.length ? null : (outfits[0] ?? null)];
  }),
) as Record<PoseId, OutfitId | null>;

/** The outfit actually shown for a requested pose and outfit. */
export function shownOutfit(pose: PoseId, outfit: OutfitId): OutfitId {
  return POSE_OUTFIT[pose] ?? outfit;
}

/** Base sprite of a pose in an outfit (special poses keep their own outfit). */
export function baseSprite(pose: PoseId, outfit: OutfitId): FullSprite {
  const sprite =
    BASES.get(baseKey(pose, shownOutfit(pose, outfit))) ??
    BASES.get(baseKey(pose, 'casual-jacket')) ??
    BASES.get(baseKey('stand', 'casual-jacket'));
  if (!sprite) throw new Error(`No sprite for ${pose} in ${outfit}.`);
  return sprite;
}

/** A whole-figure variant of `base` (`wave`, `laugh`, `yawn`, `stir`, …), if it was drawn. */
export function variantOf(base: FullSprite, variant: string): FullSprite | undefined {
  return FULL.find(
    (sprite) =>
      sprite.pose === base.pose && sprite.outfit === base.outfit && sprite.variant === variant,
  );
}

/** Patches drawn over `base`, by kind (`blink`, `look-screen-left`, `type`, …). */
export function patchesOf(base: FullSprite): ReadonlyMap<string, PatchSprite> {
  return new Map(
    PATCHES.filter((patch) => patch.base === base.id).map((patch) => [patch.variant, patch]),
  );
}

/** Background loading order: what the idle loop shows first, then the hero reactions. */
const WARM_UP_ORDER = [
  'stir',
  'type',
  'blink',
  'look-screen-left',
  'look-screen-right',
  'yawn',
  'stretch',
  'wave',
  'laugh',
  'shy-blush',
  'surprised',
  'hug',
];

/**
 * Everything drawn for `base` besides the base sprite itself (patches and whole-figure variants), in
 * the order it should load once the base is on screen.
 */
export function warmUpList(base: FullSprite): Sprite[] {
  const rank = (sprite: Sprite): number => {
    const index = WARM_UP_ORDER.indexOf(sprite.variant);
    return index < 0 ? WARM_UP_ORDER.length : index;
  };
  const variants = FULL.filter(
    (sprite) =>
      sprite.pose === base.pose && sprite.outfit === base.outfit && sprite.variant !== 'base',
  );
  return [...patchesOf(base).values(), ...variants].sort((a, b) => rank(a) - rank(b));
}

/** Wardrobe thumbnail of an outfit (the stand sprite, cropped the same way for every outfit). */
export function thumbnailUrl(outfit: OutfitId): string {
  return assetUrl(SHEET.thumbnails.file.replace('<outfit>', outfit));
}

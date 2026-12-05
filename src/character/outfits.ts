/**
 * The wardrobe outfits (PROJECT AC5.1) in display order and their thumbnails: full-body cut-outs of
 * the stand sprites, the same crop for every outfit. The character decodes them once per app run at
 * the end of its background warm-up, so the wardrobe opens with its pictures ready.
 */
import type { OutfitId, OutfitMeta } from '../contracts';
import { svgEl } from './fx';
import { SHEET, loadImage, thumbnailUrl } from './sprites';
import { t } from './strings';

const ORDER: readonly OutfitId[] = [
  'casual-jacket',
  'hoodie',
  'office',
  'streetwear',
  'sporty',
  'beach',
  'date-night',
  'suit',
  'chef',
  'pajamas',
];

/** The ten wardrobe entries in display order, with their English labels. */
export const OUTFITS: readonly OutfitMeta[] = ORDER.map((id) => ({
  id,
  label: t.catalogs.en[id],
}));

/** Wardrobe label of `outfit` in the active UI language. */
export function outfitLabel(outfit: OutfitId): string {
  return t(outfit);
}

/** Full-body wardrobe thumbnail of `outfit`. */
export function createOutfitThumbnail(outfit: OutfitId): SVGSVGElement {
  const [width, height] = SHEET.thumbnails.size;
  return svgEl(
    'svg',
    {
      class: 'sr-outfit-thumb',
      viewBox: `0 0 ${width} ${height}`,
      'aria-hidden': 'true',
      focusable: 'false',
    },
    [svgEl('image', { href: thumbnailUrl(outfit), width, height })],
  );
}

/** Thumbnails loaded in this run; the decoded images are kept so the wardrobe's come from memory. */
const preloaded = new Map<
  OutfitId,
  { image: HTMLImageElement; ready: Promise<void>; done: boolean }
>();

/** Fetches (low priority) and decodes the thumbnail of `outfit`, at most once per app run. */
export function preloadThumbnail(outfit: OutfitId): Promise<void> {
  const known = preloaded.get(outfit);
  if (known) return known.ready;
  const { image, ready } = loadImage(thumbnailUrl(outfit), 'low');
  const entry = { image, ready, done: false };
  entry.ready = ready.then(() => {
    entry.done = true;
  });
  preloaded.set(outfit, entry);
  return entry.ready;
}

/** The thumbnail of `outfit` has been decoded (or given up on) in this run. */
export function thumbnailDone(outfit: OutfitId): boolean {
  return preloaded.get(outfit)?.done === true;
}

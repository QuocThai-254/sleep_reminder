/**
 * Character area (session 02, T20–T25): public entry point (ARCHITECTURE §5).
 * A raster chibi generated from the owner-approved concept and animated in code (ADR-017);
 * see docs/art/CHARACTER.md for the art, the sprite metadata and how to regenerate it.
 */
import type { OutfitId, OutfitMeta } from '../contracts';
import { svgEl } from './fx';
import { SHEET, thumbnailUrl } from './sprites';
import './character.css';

export type { Appearance, CharacterController } from '../contracts';
export { activePose, createCharacter } from './controller';
export { POSE_OUTFIT, shownOutfit } from './sprites';

/** The ten wardrobe entries in display order (PROJECT AC5.1). */
export const OUTFITS: readonly OutfitMeta[] = [
  { id: 'casual-jacket', label: 'Casual jacket' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'office', label: 'Office' },
  { id: 'streetwear', label: 'Streetwear' },
  { id: 'sporty', label: 'Sporty' },
  { id: 'beach', label: 'Beach' },
  { id: 'date-suit', label: 'Date suit' },
  { id: 'ao-dai', label: 'Áo dài' },
  { id: 'chef', label: 'Chef' },
  { id: 'pajamas', label: 'Pajamas' },
];

/** Full-body wardrobe thumbnail of `outfit` (cut from its stand sprite, same crop for all). */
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

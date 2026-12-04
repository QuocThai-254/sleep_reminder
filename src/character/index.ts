/**
 * Character area (session 02, T20–T25): public entry point (ARCHITECTURE §5).
 * A raster chibi generated from the owner-approved concept and animated in code (ADR-017);
 * see docs/art/CHARACTER.md for the art, the sprite metadata and how to regenerate it.
 */
import './character.css';

export type { Appearance, CharacterController } from '../contracts';
export { activePose, createCharacter } from './controller';
export { OUTFITS, createOutfitThumbnail, outfitLabel } from './outfits';
export { POSE_OUTFIT, shownOutfit } from './sprites';

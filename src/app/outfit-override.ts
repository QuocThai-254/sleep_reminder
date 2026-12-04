import type { OutfitId, OutfitOverride, StoragePort } from '../contracts';
import { OUTFIT_IDS } from '../contracts';

const KNOWN_OUTFITS: ReadonlySet<string> = new Set(OUTFIT_IDS);

const isOutfitId = (value: unknown): value is OutfitId =>
  typeof value === 'string' && KNOWN_OUTFITS.has(value);

/**
 * A stored wardrobe pick this version can show, or null. Data written by an older version may name an
 * outfit that no longer exists (renamed or removed ids), which would leave the character blank, or carry
 * an unreadable end, which would keep the pick forever.
 */
export function validOutfitOverride(value: unknown): OutfitOverride | null {
  if (typeof value !== 'object' || value === null) return null;
  const { outfit, until } = value as Record<string, unknown>;
  if (!isOutfitId(outfit) || typeof until !== 'string' || Number.isNaN(Date.parse(until))) {
    return null;
  }
  return { outfit, until };
}

/** What the wardrobe shows as picked: the pick's outfit if it exists in this version, else Auto. */
export const wardrobeChoice = (pick: OutfitOverride | null): OutfitId | 'auto' =>
  pick && isOutfitId(pick.outfit) ? pick.outfit : 'auto';

/**
 * Reads the saved wardrobe pick. A pick this version cannot show is read as none and cleared; a failed
 * clear goes to `onError` and does not stop the caller (the stale pick is ignored either way).
 */
export async function readOutfitOverride(
  storage: Pick<StoragePort, 'getSetting' | 'setSetting'>,
  onError: (error: unknown) => void,
): Promise<OutfitOverride | null> {
  const saved: unknown = (await storage.getSetting('outfitOverride')) ?? null;
  const valid = validOutfitOverride(saved);
  if (saved !== null && valid === null) {
    await storage.setSetting('outfitOverride', null).catch(onError);
  }
  return valid;
}

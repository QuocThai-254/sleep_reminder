/** The ten outfits of the wardrobe (PROJECT AC5.1). */
export const OUTFIT_IDS = [
  'pajamas',
  'casual-jacket',
  'chef',
  'hoodie',
  'office',
  'sporty',
  'streetwear',
  'ao-dai',
  'beach',
  'date-suit',
] as const;
export type OutfitId = (typeof OUTFIT_IDS)[number];

/** Wardrobe entry. */
export interface OutfitMeta {
  id: OutfitId;
  /** English label shown in the wardrobe. */
  label: string;
}

/** Outfit picked in the wardrobe; it replaces the scene default until `until`. */
export interface OutfitOverride {
  outfit: OutfitId;
  /** ISO 8601 instant: the end of the scene in which the outfit was picked. */
  until: string;
}

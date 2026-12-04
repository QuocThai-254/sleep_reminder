import { describe, expect, it } from 'vitest';
import { OUTFIT_IDS, POSE_IDS, ZONE_IDS } from '../contracts';
import type { FullSprite, Point } from './sprites';
import {
  POSE_OUTFIT,
  SHEET,
  assetUrl,
  baseSprite,
  patchesOf,
  shownOutfit,
  thumbnailUrl,
  variantOf,
  warmUpList,
} from './sprites';

const FILES = Object.keys(
  import.meta.glob('../assets/character/**/*.webp', { query: '?url', import: 'default' }),
).map((path) => path.replace('../assets/character/', ''));

const full = SHEET.sprites.filter((s): s is FullSprite => s.layer === 'full');
const inside = ([x, y]: Point): boolean => x >= 0 && x <= 400 && y >= 0 && y <= 600;

describe('sprite metadata (src/assets/character/sprites.json)', () => {
  it('lists every committed image exactly once, and every listed file exists', () => {
    const listed = [
      ...SHEET.sprites.map((s) => s.file),
      ...OUTFIT_IDS.map((o) => SHEET.thumbnails.file.replace('<outfit>', o)),
    ];
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual([...FILES].sort());
    for (const file of listed) expect(() => assetUrl(file)).not.toThrow();
    for (const outfit of OUTFIT_IDS) expect(thumbnailUrl(outfit)).toBeTruthy();
  });

  it('places every sprite inside the 400 × 600 viewBox at 2 px per unit', () => {
    expect(SHEET.viewBox).toEqual([0, 0, 400, 600]);
    expect(SHEET.ground).toEqual([200, 590]);
    for (const s of SHEET.sprites) {
      const { x, y, width, height } = s.place;
      expect(inside([x, y]) && inside([x + width, y + height]), s.id).toBe(true);
      expect(s.size, s.id).toEqual([width * SHEET.pxPerUnit, height * SHEET.pxPerUnit]);
    }
  });

  it('stands every full sprite on the ground line (no jump when sprites swap)', () => {
    for (const s of full) {
      // Trimmed to whole units plus a one-unit margin below the ground contact at y = 590.
      expect(s.place.y + s.place.height, s.id).toBeGreaterThanOrEqual(590);
      expect(s.place.y + s.place.height, s.id).toBeLessThanOrEqual(596);
    }
  });

  it('gives every full sprite its anchors and the six hit zones inside the viewBox', () => {
    for (const s of full) {
      const { headTop, eyes, cheeks, mouth, hands } = s.anchors;
      for (const point of [headTop, mouth, ...eyes, ...cheeks, ...hands]) {
        expect(inside(point), s.id).toBe(true);
      }
      expect(Object.keys(s.zones).sort(), s.id).toEqual([...ZONE_IDS].sort());
      for (const zone of ZONE_IDS) {
        expect(s.zones[zone].length, `${s.id} ${zone}`).toBeGreaterThanOrEqual(3);
        for (const point of s.zones[zone]) expect(inside(point), `${s.id} ${zone}`).toBe(true);
      }
    }
  });

  it('resolves every pose and outfit to a base sprite (special poses keep their outfit)', () => {
    expect(POSE_OUTFIT).toEqual({
      stand: null,
      sleepy: 'pajamas',
      cook: 'chef',
      'sit-laptop': 'pajamas',
      'lie-sleep': 'pajamas',
    });
    for (const pose of POSE_IDS) {
      for (const outfit of OUTFIT_IDS) {
        const sprite = baseSprite(pose, outfit);
        expect(sprite.pose).toBe(pose);
        expect(sprite.variant).toBe('base');
        expect(sprite.outfit).toBe(shownOutfit(pose, outfit));
        expect(sprite.outfit).toBe(pose === 'stand' ? outfit : POSE_OUTFIT[pose]);
      }
    }
  });

  it('loads the idle frames before the hero reactions, and every extra image once', () => {
    const ids = (pose: (typeof POSE_IDS)[number], outfit: (typeof OUTFIT_IDS)[number]) =>
      warmUpList(baseSprite(pose, outfit)).map((sprite) => sprite.variant);
    expect(ids('stand', 'casual-jacket')).toEqual([
      'blink',
      'look-screen-left',
      'look-screen-right',
      'wave',
      'laugh',
      'shy-blush',
      'surprised',
      'hug',
    ]);
    expect(ids('cook', 'chef')).toEqual(['stir', 'blink']);
    expect(ids('sit-laptop', 'pajamas')).toEqual(['type', 'blink']);
    expect(ids('sleepy', 'pajamas')).toEqual(['blink', 'yawn', 'stretch']);
    expect(ids('lie-sleep', 'pajamas')).toEqual([]);
    for (const base of full.filter((s) => s.variant === 'base')) {
      const extras = SHEET.sprites.filter(
        (s) => s.id !== base.id && s.pose === base.pose && s.outfit === base.outfit,
      );
      expect(
        warmUpList(base)
          .map((s) => s.id)
          .sort(),
        base.id,
      ).toEqual(extras.map((s) => s.id).sort());
    }
  });

  it('has the drawn variants and patches the idle loops and reactions use', () => {
    const jacket = baseSprite('stand', 'casual-jacket');
    for (const hero of ['wave', 'laugh', 'shy-blush', 'surprised', 'hug']) {
      expect(variantOf(jacket, hero)?.id).toBe(`stand-casual-jacket-${hero}`);
    }
    expect(variantOf(baseSprite('sleepy', 'pajamas'), 'yawn')).toBeDefined();
    expect(variantOf(baseSprite('sleepy', 'pajamas'), 'stretch')).toBeDefined();
    expect(variantOf(baseSprite('cook', 'chef'), 'stir')).toBeDefined();
    expect(patchesOf(baseSprite('sit-laptop', 'pajamas')).has('type')).toBe(true);
    for (const outfit of OUTFIT_IDS) {
      expect(patchesOf(baseSprite('stand', outfit)).has('blink'), outfit).toBe(true);
    }
    for (const s of SHEET.sprites) {
      if (s.layer !== 'patch') continue;
      const base = full.find((b) => b.id === s.base);
      expect(base, s.id).toBeDefined();
      if (!base) continue;
      // A patch covers part of its base sprite.
      expect(s.place.x).toBeGreaterThanOrEqual(base.place.x);
      expect(s.place.y).toBeGreaterThanOrEqual(base.place.y);
      expect(s.place.x + s.place.width).toBeLessThanOrEqual(base.place.x + base.place.width);
      expect(s.place.y + s.place.height).toBeLessThanOrEqual(base.place.y + base.place.height);
    }
  });
});

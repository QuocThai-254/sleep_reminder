/**
 * Character placement (session 03, ARCHITECTURE §5.1): the box of `characterSlot` for each background
 * and pose, so that the sprite's contact point rests on the floor, on the mattress or (pot base) on the
 * kitchen counter. Boxes are in % of the board, whose height is the stage height.
 */
import type { PoseId } from '../contracts';
import { CHARACTER_VIEWBOX } from '../contracts';
import { BOARD_ASPECT, type BackgroundMeta } from './backgrounds';

/** `left` is the slot's centre x (% of the board width); `bottom` and `height` are % of the board height. */
export interface SlotBox {
  left: number;
  bottom: number;
  height: number;
}

/**
 * Sprite geometry per pose in viewBox units (`0 0 400 600`), measured on the character sprites
 * (session 02). The extent covers every variant of the pose (reactions, stretch, chef hat), so none of
 * them leaves the visible area.
 */
export interface PoseAnchor {
  /** y that rests on the furniture: soles, crossed legs or blanket on the mattress, pot base on the counter. */
  contactY: number;
  /** Horizontal extent of the drawn figure with its props. */
  x0: number;
  x1: number;
  /** Top of the drawn figure. */
  top: number;
}

export const POSE_ANCHORS: Readonly<Record<PoseId, PoseAnchor>> = {
  stand: { contactY: 590, x0: 54, x1: 343, top: 55 },
  sleepy: { contactY: 590, x0: 83, x1: 305, top: 17 },
  // The pot base (its curve runs from y 426 at the sides to 432 in the middle) meets the counter edge;
  // the counter, a foreground layer, hides everything below it.
  cook: { contactY: 428, x0: 90, x1: 306, top: 55 },
  // Cross-legged on the mattress, laptop on the lap; the crossed legs rest on the mattress front edge.
  'sit-laptop': { contactY: 590, x0: 69, x1: 320, top: 193 },
  // Lying with the head and pillow on the left; the scene supplies only a bare mattress.
  'lie-sleep': { contactY: 590, x0: 19.5, x1: 380, top: 395 },
};

/** Slot width as a fraction of the board width, for a slot `scale` high (fraction of the board height). */
export const slotWidthOf = (scale: number): number =>
  (scale * (CHARACTER_VIEWBOX.width / CHARACTER_VIEWBOX.height)) / BOARD_ASPECT;

interface Spot {
  /** Centre x of the slot (board fraction). */
  cx: number;
  /** Board y of the sprite's anchor line. */
  y: number;
  /** Sprite y that sits on `y`. */
  anchorY: number;
  /** Slot height (board fraction). */
  scale: number;
}

function spotFor(meta: BackgroundMeta, pose: PoseId): Spot {
  const anchor = POSE_ANCHORS[pose];
  const { counter, bed, floor } = meta;
  if (counter) {
    // Every pose stands behind the counter at the cook's depth, so a pose change never jumps.
    return { cx: floor.x, y: counter.y, anchorY: POSE_ANCHORS.cook.contactY, scale: floor.scale };
  }
  if (bed && pose === 'sit-laptop') {
    return { cx: bed.sit.x, y: bed.edge, anchorY: anchor.contactY, scale: bed.sit.scale };
  }
  if (bed && pose === 'lie-sleep') {
    const { scale, left } = bed.lie;
    const width = slotWidthOf(scale);
    // The pillow end starts right of the headboard post.
    const cx = left - (anchor.x0 / CHARACTER_VIEWBOX.width) * width + width / 2;
    return { cx, y: bed.edge, anchorY: anchor.contactY, scale };
  }
  return { cx: floor.x, y: floor.y, anchorY: anchor.contactY, scale: floor.scale };
}

/** Slot box for `pose` in the background described by `meta`. */
export function placeCharacter(meta: BackgroundMeta, pose: PoseId): SlotBox {
  const spot = spotFor(meta, pose);
  const top = spot.y - (spot.anchorY / CHARACTER_VIEWBOX.height) * spot.scale;
  return { left: spot.cx * 100, bottom: (1 - top - spot.scale) * 100, height: spot.scale * 100 };
}

/** Board-fraction bounds of the drawn figure of `pose` inside `box`, and where its contact line lands. */
export function figureBounds(
  box: SlotBox,
  pose: PoseId,
): { x0: number; x1: number; top: number; contact: number } {
  const anchor = POSE_ANCHORS[pose];
  const scale = box.height / 100;
  const width = slotWidthOf(scale);
  const left = box.left / 100 - width / 2;
  const top = 1 - box.bottom / 100 - scale;
  const { width: vw, height: vh } = CHARACTER_VIEWBOX;
  return {
    x0: left + (anchor.x0 / vw) * width,
    x1: left + (anchor.x1 / vw) * width,
    top: top + (anchor.top / vh) * scale,
    contact: top + (anchor.contactY / vh) * scale,
  };
}

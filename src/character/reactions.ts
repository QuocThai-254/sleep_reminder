/**
 * Reaction scripts (PROJECT AC4.2): what the whole figure does (CSS transform keyframes, origin at the
 * feet), which whole-figure variant or patch shows when, and which vector overlays pop up. Every
 * script lasts at most 2.5 s; the controller runs it and can interrupt it at any time.
 */
import type { PoseId, ReactionId } from '../contracts';
import {
  angerMark,
  blush,
  burst,
  dust,
  exclaim,
  heart,
  lines,
  mumble,
  note,
  offset,
  pillow,
  puffCloud,
  puffedCheek,
  sparkle,
  star,
  steam,
  sweatDrop,
  swirlEye,
  teaCup,
  waveArcs,
  zGlyph,
} from './fx';
import type { Point, SpriteAnchors } from './sprites';

/** What a script may know about the character when it starts. */
export interface ReactionStage {
  pose: PoseId;
  reduced: boolean;
  /** Anchors of the base sprite. */
  anchors: SpriteAnchors;
  /** Anchors of a whole-figure variant, if it exists. */
  variantAnchors(name: string): SpriteAnchors | undefined;
  /** The whole-figure variant exists for this sprite and is decoded, so it can show at once. */
  canShow(name: string): boolean;
  /** Patch kinds of the base sprite (`blink`, `type`, …). */
  hasPatch(kind: string): boolean;
  /** Hand that was touched last: 0 = the character's right hand (screen left), 1 = his left. */
  hand: 0 | 1;
}

export interface FxTiming {
  delay?: number;
  duration: number;
  easing?: string;
  iterations?: number;
}

export interface FxCue {
  make(): SVGElement;
  /** Where the overlay's centre goes (viewBox units). */
  at: Point;
  /** Keyframes of the overlay around its own centre. */
  frames: Keyframe[];
  timing: FxTiming;
}

export interface ReactionScript {
  /** Length in ms (≤ 2500). */
  duration: number;
  /** Keyframes of the whole figure (CSS `transform`). */
  motion: Keyframe[] | null;
  easing: string;
  /** Whole-figure variant shown from `from` to `to` ms. */
  variant: { name: string; from: number; to: number } | null;
  /** Patches over the base sprite; `every` toggles the patch on and off at that period. */
  patches: { kind: string; from: number; to: number; every?: number }[];
  /** Alternate the base sprite with a variant every `every` ms (stirring). */
  flip: { name: string; every: number } | null;
  fx: FxCue[];
}

export const MAX_REACTION_MS = 2500;

/** One figure keyframe: offsets in viewBox units, rotation in degrees, scale factors. */
type Pose = [offset: number, x?: number, y?: number, rotate?: number, sx?: number, sy?: number];

function figure(keys: readonly Pose[], k: number): Keyframe[] {
  return keys.map(([at, x = 0, y = 0, r = 0, sx = 1, sy = sx]) => ({
    offset: at,
    // The figure box is 400 × 600 units: 1 % of its width is 4 units, of its height 6 units.
    transform:
      `translate(${round((x * k) / 4)}%, ${round((y * k) / 6)}%) rotate(${round(r * k)}deg) ` +
      `scale(${round(1 + (sx - 1) * k)}, ${round(1 + (sy - 1) * k)})`,
  }));
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

/** Grows in, holds, fades out (in place). */
function pop(make: () => SVGElement, at: Point, delay: number, duration = 700, peak = 1.15): FxCue {
  return {
    make,
    at,
    frames: [
      { offset: 0, transform: 'scale(0.2)', opacity: 0 },
      { offset: 0.25, transform: `scale(${peak})`, opacity: 1 },
      { offset: 0.4, transform: 'scale(1)', opacity: 1 },
      { offset: 0.8, transform: 'scale(1)', opacity: 1 },
      { offset: 1, transform: 'scale(0.7)', opacity: 0 },
    ],
    timing: { delay, duration },
  };
}

/** Appears and drifts by (dx, dy) while fading out; no drift with reduced motion. */
function rise(
  make: () => SVGElement,
  at: Point,
  delay: number,
  duration: number,
  dx: number,
  dy: number,
  travel: number,
): FxCue {
  const [x, y] = [dx * travel, dy * travel];
  return {
    make,
    at,
    frames: [
      { offset: 0, transform: 'translate(0px, 0px) scale(0.5)', opacity: 0 },
      { offset: 0.2, transform: `translate(${x * 0.2}px, ${y * 0.2}px) scale(1)`, opacity: 1 },
      { offset: 0.7, transform: `translate(${x * 0.7}px, ${y * 0.7}px) scale(1)`, opacity: 1 },
      { offset: 1, transform: `translate(${x}px, ${y}px) scale(0.9)`, opacity: 0 },
    ],
    timing: { delay, duration, easing: 'ease-out' },
  };
}

/** Fades in, stays, fades out. */
function hold(make: () => SVGElement, at: Point, delay: number, duration: number): FxCue {
  return {
    make,
    at,
    frames: [
      { offset: 0, opacity: 0 },
      { offset: 0.15, opacity: 1 },
      { offset: 0.85, opacity: 1 },
      { offset: 1, opacity: 0 },
    ],
    timing: { delay, duration },
  };
}

/** Three stars circling above the head. */
function orbit(head: Point, delay: number, duration: number, travel: number): FxCue[] {
  const center: Point = [head[0], head[1] - 4];
  return [0, 1, 2].map((i) => {
    const steps = 8;
    const frames: Keyframe[] = [];
    for (let s = 0; s <= steps; s++) {
      const angle = ((s / steps + i / 3) * 2 * Math.PI) % (2 * Math.PI);
      const x = Math.cos(angle) * 58 * travel;
      const y = Math.sin(angle) * 14 * travel;
      const fade = s === 0 || s === steps ? 0 : 1;
      frames.push({
        offset: s / steps,
        transform: `translate(${round(x)}px, ${round(y)}px)`,
        opacity: fade,
      });
    }
    return {
      make: () => star(0.9),
      at: travel === 0 ? offset(center, (i - 1) * 40, 0) : center,
      frames,
      timing: { delay, duration },
    };
  });
}

const highestHand = (anchors: SpriteAnchors): Point =>
  anchors.hands[0][1] <= anchors.hands[1][1] ? anchors.hands[0] : anchors.hands[1];

/** The script of `reaction` for the current pose, sprite and motion preference. */
export function scriptFor(reaction: ReactionId, s: ReactionStage): ReactionScript {
  const asleep = s.pose === 'lie-sleep';
  // Reduced motion keeps a quarter of the movement; lying in bed keeps him on the mattress.
  const k =
    (s.reduced ? 0.25 : 1) *
    (asleep && reaction !== 'turn-over' && reaction !== 'sleep-mumble' ? 0.3 : 1);
  const travel = s.reduced ? 0 : 1;
  const a = s.anchors;
  const blink = (from: number, to: number): ReactionScript['patches'] =>
    s.hasPatch('blink') ? [{ kind: 'blink', from, to }] : [];
  const script = (duration: number, parts: Partial<ReactionScript>): ReactionScript => ({
    duration,
    motion: null,
    easing: 'ease-in-out',
    variant: null,
    patches: [],
    flip: null,
    fx: [],
    ...parts,
  });
  const hero = (name: string, duration: number): ReactionScript['variant'] =>
    s.canShow(name) ? { name, from: 0, to: duration - 100 } : null;

  switch (reaction) {
    case 'happy-squint':
      return script(1500, {
        motion: figure(
          [[0], [0.15, 0, 4, 0, 1.02, 0.97], [0.3], [0.45, 0, 4, 0, 1.02, 0.97], [0.6], [1]],
          k,
        ),
        patches: blink(60, 1350),
        fx: [
          pop(() => sparkle(0.9), offset(a.headTop, -72, 18), 100),
          pop(() => sparkle(0.7), offset(a.headTop, 74, 6), 300),
          pop(() => sparkle(0.6), offset(a.headTop, 0, -16), 500),
          rise(() => heart(0.7), offset(a.headTop, 88, 62), 450, 1000, 6, -40, travel),
        ],
      });

    case 'blush': {
      const variant = hero('shy-blush', 1800);
      return script(1800, {
        motion: figure([[0], [0.3, 0, 0, -2.5], [0.65, 0, 0, 1.5], [1]], k),
        variant,
        patches: variant ? [] : blink(120, 1500),
        fx: [
          ...(variant ? [] : a.cheeks.map((cheek) => hold(() => blush(), cheek, 0, 1700))),
          pop(() => heart(0.8), offset(a.headTop, 84, 46), 350, 1100),
          pop(() => sparkle(0.6), offset(a.headTop, -76, 30), 600),
        ],
      });
    }

    case 'puff-cheeks':
      return script(1600, {
        motion: figure(
          [[0], [0.15, 0, 2, -1.5], [0.3, 0, 0, 1.5], [0.45, 0, 2, -1.5], [0.6, 0, 0, 1.2], [1]],
          k,
        ),
        fx: [
          ...([0, 1] as const).map((i): FxCue => ({
            make: () => puffedCheek(i === 0 ? -1 : 1),
            at: offset(a.cheeks[i], i === 0 ? -5 : 5, 0),
            frames: [
              { offset: 0, transform: 'scale(0.6)', opacity: 0 },
              { offset: 0.2, transform: 'scale(1.12)', opacity: 1 },
              { offset: 0.35, transform: 'scale(1)', opacity: 1 },
              { offset: 0.6, transform: 'scale(1.06)', opacity: 1 },
              { offset: 0.85, transform: 'scale(1)', opacity: 1 },
              { offset: 1, transform: 'scale(0.9)', opacity: 0 },
            ],
            timing: { duration: 1550 },
          })),
          pop(() => angerMark(), offset(a.headTop, 76, 34), 100, 1400),
          rise(() => puffCloud(0.8), offset(a.mouth, -24, 4), 1100, 450, -14, 2, travel),
          rise(() => puffCloud(0.8), offset(a.mouth, 24, 4), 1100, 450, 14, 2, travel),
        ],
      });

    case 'giggle':
      return script(1400, {
        motion: figure(
          [
            [0],
            [0.12, 0, -2, 2.5],
            [0.25, 0, 0, -2.5],
            [0.37, 0, -2, 2.5],
            [0.5, 0, 0, -2.5],
            [0.62, 0, -2, 2],
            [0.75, 0, 0, -1.5],
            [1],
          ],
          k,
        ),
        patches: blink(80, 1300),
        fx: [
          rise(() => note(0.9), offset(a.mouth, -44, -28), 100, 1000, -10, -40, travel),
          rise(() => note(0.8, '#ffb0c8'), offset(a.mouth, 46, -38), 350, 1000, 10, -40, travel),
          pop(() => lines(12, 6), offset(a.hands[1], 26, -46), 150, 900),
        ],
      });

    case 'hop':
      return script(900, {
        motion: figure(
          [
            [0],
            [0.16, 0, 0, 0, 1.06, 0.92],
            [0.45, 0, -42, 0, 0.97, 1.05],
            [0.72],
            [0.82, 0, 0, 0, 1.05, 0.94],
            [1],
          ],
          k,
        ),
        fx: asleep
          ? []
          : [
              rise(() => dust(), [145, 584], 600, 300, -14, -2, travel),
              rise(() => dust(), [255, 584], 600, 300, 14, -2, travel),
            ],
      });

    case 'hug': {
      const variant = hero('hug', 2200);
      const chest: Point = [a.mouth[0], a.mouth[1] + 110];
      return script(2200, {
        motion: figure(
          [[0], [0.2, 0, 0, 0, 1.035, 0.975], [0.45], [0.65, 0, 0, 0, 1.03, 0.98], [1]],
          k,
        ),
        variant,
        patches: variant ? [] : blink(100, 2000),
        fx: (
          [
            [-34, 0, 1, -18],
            [30, 180, 0.8, 14],
            [-6, 380, 1.15, -6],
            [42, 560, 0.75, 20],
            [-46, 760, 0.9, -22],
          ] as const
        ).map(([dx, delay, size, drift]) =>
          rise(() => heart(size), offset(chest, dx, 0), delay, 1200, drift, -150, travel),
        ),
      });
    }

    case 'spin-dizzy': {
      const spin = !s.reduced && !asleep;
      return script(2300, {
        motion: figure(
          spin
            ? [
                [0],
                [0.12, 0, -10, 0, -1, 1],
                [0.24, 0, -10, 0, 1, 1],
                [0.36, 0, -10, 0, -1, 1],
                [0.46],
                [0.56, 0, 0, 4],
                [0.68, 0, 0, -4],
                [0.8, 0, 0, 3],
                [0.9, 0, 0, -2],
                [1],
              ]
            : [[0], [0.3, 0, 0, 4], [0.55, 0, 0, -4], [0.8, 0, 0, 2], [1]],
          k,
        ),
        fx: [
          ...(spin
            ? [
                pop(() => lines(), offset(a.hands[0], -34, -50), 0, 1000),
                pop(() => lines(), offset(a.hands[1], 34, -50), 0, 1000),
              ]
            : []),
          ...orbit(a.headTop, 1000, 1300, travel),
          ...a.eyes.map((eye) => hold(() => swirlEye(), eye, 1000, 1200)),
        ],
      });
    }

    case 'laugh': {
      const variant = hero('laugh', 1800);
      return script(1800, {
        motion: figure(
          [[0], [0.12, 0, -6], [0.25], [0.37, 0, -6], [0.5], [0.62, 0, -5], [0.75], [1]],
          k,
        ),
        variant,
        patches: variant ? [] : blink(60, 1700),
        fx: [
          pop(() => sparkle(0.8), offset(a.headTop, -78, 26), 100),
          pop(() => sparkle(0.6), offset(a.headTop, 80, 14), 400),
          rise(() => note(0.9), offset(a.mouth, 52, -30), 250, 1000, 12, -40, travel),
          pop(() => lines(10, 6), offset(a.mouth, -58, -6), 200, 800),
        ],
      });
    }

    case 'wave': {
      const variant = hero('wave', 1800);
      const hand = highestHand((variant && s.variantAnchors('wave')) || a);
      const left = hand[0] < 200;
      return script(1800, {
        motion: figure(
          [
            [0],
            [0.25, 0, 0, left ? -3 : 3],
            [0.5, 0, 0, left ? 2 : -2],
            [0.75, 0, 0, left ? -2 : 2],
            [1],
          ],
          k,
        ),
        variant,
        fx: [
          {
            make: () => waveArcs(),
            at: offset(hand, left ? -10 : 10, 0),
            frames: [
              { offset: 0, transform: `scale(${left ? 1 : -1}, 1)`, opacity: 0 },
              { offset: 0.2, transform: `scale(${left ? 1 : -1}, 1)`, opacity: 1 },
              { offset: 0.8, transform: `scale(${left ? 1 : -1}, 1)`, opacity: 1 },
              { offset: 1, transform: `scale(${left ? 1 : -1}, 1)`, opacity: 0 },
            ],
            timing: { delay: 150, duration: 1500 },
          },
          pop(() => sparkle(0.7), offset(hand, left ? 26 : -26, -30), 400),
        ],
      });
    }

    case 'high-five': {
      const hand = a.hands[s.hand];
      const lean = s.hand === 0 ? -4 : 4;
      return script(1200, {
        motion: figure([[0], [0.25, 0, -6, lean], [0.5, 0, 0, lean / 2], [1]], k),
        fx: [
          pop(() => burst(), offset(hand, s.hand === 0 ? -6 : 6, -8), 120, 550, 1.3),
          pop(() => sparkle(0.7), offset(hand, s.hand === 0 ? -34 : 34, -30), 220),
          pop(() => sparkle(0.5), offset(hand, s.hand === 0 ? -20 : 20, 26), 380),
        ],
      });
    }

    case 'dizzy-stars':
      return script(2200, {
        motion: figure(
          [
            [0],
            [0.12, -6, 0, -5],
            [0.28, 6, 0, 5],
            [0.44, -5, 0, -4],
            [0.6, 4, 0, 3],
            [0.76, -2, 0, -2],
            [1],
          ],
          k,
        ),
        fx: [
          ...orbit(a.headTop, 0, 2200, travel),
          ...a.eyes.map((eye) => hold(() => swirlEye(), eye, 100, 2000)),
          rise(() => sweatDrop(), offset(a.headTop, 74, 52), 300, 1200, 0, 16, travel),
        ],
      });

    case 'surprised':
      return script(1400, {
        motion: figure([[0], [0.12, 0, -16, 0, 0.97, 1.05], [0.3, 0, -6], [0.5], [1]], k),
        variant: hero('surprised', 1400),
        fx: [
          pop(() => exclaim(), offset(a.headTop, 0, -24), 0, 1100, 1.3),
          rise(() => sweatDrop(0.9), offset(a.headTop, 76, 48), 200, 1000, 0, 14, travel),
        ],
      });

    case 'yawn': {
      const variant = hero('yawn', 2000);
      return script(2000, {
        motion: figure([[0], [0.4, 0, -2, 0, 0.985, 1.025], [0.7, 0, -2, 0, 0.985, 1.025], [1]], k),
        variant,
        patches: variant ? [] : blink(250, 1750),
        fx: [
          rise(() => puffCloud(0.7), offset(a.mouth, 26, -6), 500, 1100, 12, -18, travel),
          pop(() => sparkle(0.45, '#dff3ff'), offset(a.eyes[1], 18, 6), 900, 900),
        ],
      });
    }

    case 'stretch': {
      const variant = hero('stretch', 2000);
      return script(2000, {
        motion: figure(
          [
            [0],
            [0.45, 0, -3, 0, 0.98, 1.045],
            [0.7, 0, -3, 0, 0.98, 1.045],
            [0.85, 0, 0, 0, 1.02, 0.98],
            [1],
          ],
          k,
        ),
        variant,
        patches: variant ? [] : blink(200, 1800),
        fx: [
          pop(() => sparkle(0.8), offset(a.headTop, -60, -12), 700),
          pop(() => sparkle(0.6), offset(a.headTop, 64, -20), 900),
        ],
      });
    }

    case 'turn-over':
      return script(1800, {
        motion: figure(
          asleep
            ? [[0], [0.25, -3, -4, -1.8], [0.55, 2, -2, 1.2], [0.8, 0, 0, -0.4], [1]]
            : s.reduced
              ? [[0], [0.4, 0, 0, 2], [1]]
              : [[0], [0.3, 0, 0, 0, -1, 1], [0.6, 0, 0, 0, -1, 1], [1]],
          k,
        ),
        fx: [
          pop(() => lines(14, 7), asleep ? [330, 442] : offset(a.hands[1], 30, -40), 100, 900),
          rise(() => zGlyph(0.9), offset(a.headTop, 60, -6), 500, 1100, 14, -30, travel),
        ],
      });

    case 'sleep-mumble':
      return script(2000, {
        motion: figure([[0], [0.3, 0, -1.5, -0.8], [0.6, 0, 0, 0.6], [1]], k),
        fx: [
          pop(() => mumble(), offset(a.mouth, 38, -40), 0, 1900, 1.1),
          rise(() => zGlyph(0.8), offset(a.headTop, 46, -10), 300, 1300, 16, -34, travel),
        ],
      });

    case 'type-faster': {
      const typing = s.hasPatch('type');
      const desk = a.laptop ?? offset(a.mouth, 0, 140);
      return script(1800, {
        motion: figure(
          [
            [0],
            [0.1, -1.2],
            [0.2, 1.2],
            [0.3, -1.2],
            [0.4, 1.2],
            [0.5, -1],
            [0.6, 1],
            [0.7, -0.8],
            [0.8, 0.8],
            [1],
          ],
          k,
        ),
        patches: typing ? [{ kind: 'type', from: 0, to: 1750, every: 70 }] : blink(200, 1500),
        fx: [
          pop(() => sparkle(0.5), offset(desk, 40, -30), 0, 600),
          pop(() => sparkle(0.45), offset(desk, 70, -12), 300, 600),
          pop(() => sparkle(0.5), offset(desk, 20, -40), 600, 600),
          pop(() => sparkle(0.45), offset(desk, 60, -36), 900, 600),
          rise(() => sweatDrop(0.9), offset(a.headTop, 78, 58), 200, 1200, 0, 16, travel),
        ],
      });
    }

    case 'stir-pot': {
      const pot = a.pot;
      if (!pot || !s.canShow('stir')) {
        return script(1600, {
          motion: figure([[0], [0.25, 0, 0, -2], [0.5, 0, 0, 2], [0.75, 0, 0, -1.5], [1]], k),
          fx: [
            rise(() => note(0.9), offset(a.mouth, -46, -30), 0, 1000, -10, -40, travel),
            rise(() => note(0.8, '#ffb0c8'), offset(a.mouth, 46, -40), 400, 1000, 10, -40, travel),
          ],
        });
      }
      return script(2000, {
        motion: figure([[0], [0.25, 0, 2], [0.5], [0.75, 0, 2], [1]], k),
        flip: { name: 'stir', every: s.reduced ? 500 : 170 },
        fx: [
          rise(() => steam(1.1), offset(pot, -22, -6), 0, 1400, -4, -40, travel),
          rise(() => steam(1.2), offset(pot, 2, -10), 300, 1400, 4, -44, travel),
          rise(() => steam(1), offset(pot, 24, -6), 600, 1300, 2, -38, travel),
          pop(() => heart(0.8), offset(pot, 0, -70), 900, 900),
          pop(() => sparkle(0.6), offset(pot, -56, -30), 400),
        ],
      });
    }

    case 'sip-tea': {
      const target = offset(a.mouth, 26, 30);
      const from = offset(a.hands[1], 0, -12);
      const [dx, dy] = [(from[0] - target[0]) * travel, (from[1] - target[1]) * travel];
      return script(2200, {
        motion: figure([[0], [0.45, 0, 0, 1.2], [0.8, 0, 0, 1.2], [1]], k),
        patches: blink(900, 1800),
        fx: [
          {
            make: () => teaCup(),
            at: target,
            frames: [
              { offset: 0, transform: `translate(${dx}px, ${dy}px) scale(0.5)`, opacity: 0 },
              { offset: 0.15, transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 1 },
              { offset: 0.4, transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
              { offset: 0.85, transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
              { offset: 1, transform: 'translate(0px, 0px) scale(0.8)', opacity: 0 },
            ],
            timing: { duration: 2100, easing: 'ease-in-out' },
          },
          pop(() => heart(0.7), offset(a.headTop, 72, 42), 1300, 800),
        ],
      });
    }

    case 'pillow-toss': {
      const start = offset(a.hands[0], -6, -16);
      return script(1600, {
        motion: figure([[0], [0.2, 0, 0, 3], [0.4, 0, -4, -5], [0.7, 0, 0, 1], [1]], k),
        fx: [
          {
            make: () => pillow(),
            at: start,
            frames: [
              { offset: 0, transform: 'translate(0px, 0px) rotate(0deg) scale(0.6)', opacity: 0 },
              { offset: 0.12, transform: 'translate(0px, 0px) rotate(0deg) scale(1)', opacity: 1 },
              {
                offset: 0.6,
                transform: `translate(${-70 * travel}px, ${-170 * travel}px) rotate(${-200 * travel}deg) scale(1)`,
                opacity: 1,
              },
              {
                offset: 1,
                transform: `translate(${-120 * travel}px, ${-250 * travel}px) rotate(${-420 * travel}deg) scale(0.9)`,
                opacity: 0,
              },
            ],
            timing: { duration: 1500, easing: 'ease-out' },
          },
          pop(() => lines(14, 7), offset(start, 30, -20), 150, 600),
          pop(() => sparkle(0.6), offset(a.headTop, 70, 20), 500),
        ],
      });
    }
  }
}

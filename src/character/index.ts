/**
 * STUB written by session 01; owner: session 02 (T20–T24).
 * A simple placeholder chibi so the shell, scenes and interactions can be wired and tested:
 * `viewBox="0 0 400 600"` with ground contact at (200, 590), one `<g data-zone>` per hit zone, one
 * gesture (tap) and a hop as the only reaction. The real rig, poses, outfits, reactions and gesture
 * recognition replace it.
 */
import type {
  Appearance,
  CharacterController,
  InteractionEvent,
  OutfitId,
  OutfitMeta,
  PoseId,
  ReactionId,
  ZoneId,
} from '../contracts';
import { CHARACTER_VIEWBOX, TEST_IDS, ZONE_IDS } from '../contracts';
import './character.css';

export type { Appearance, CharacterController } from '../contracts';

export const OUTFITS: readonly OutfitMeta[] = [
  { id: 'pajamas', label: 'Pajamas' },
  { id: 'casual-jacket', label: 'Casual jacket' },
  { id: 'chef', label: 'Chef' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'office', label: 'Office' },
  { id: 'sporty', label: 'Sporty' },
  { id: 'streetwear', label: 'Streetwear' },
  { id: 'ao-dai', label: 'Áo dài' },
  { id: 'beach', label: 'Beach' },
  { id: 'date-suit', label: 'Date suit' },
];

/** Placeholder colours per outfit: [top, bottom]. */
const OUTFIT_COLORS: Record<OutfitId, readonly [string, string]> = {
  pajamas: ['#a9c7f2', '#a9c7f2'],
  'casual-jacket': ['#9fae98', '#5b7db8'],
  chef: ['#ffffff', '#4a4a4a'],
  hoodie: ['#f4a6bd', '#7b7b8c'],
  office: ['#f7f7f2', '#3b4252'],
  sporty: ['#ffd166', '#2b2d42'],
  streetwear: ['#3a3a3a', '#8a7f5a'],
  'ao-dai': ['#2f5d8a', '#f3f1ea'],
  beach: ['#ff9f68', '#4ecdc4'],
  'date-suit': ['#2b2d42', '#2b2d42'],
};

const DEFAULT_APPEARANCE: Appearance = {
  skin: '#f2c9a4',
  hairColor: '#2a201c',
  hairStyle: 'curtain-bangs',
  eyeColor: '#2a201c',
  glasses: true,
};

/** Pose transforms of the figure; lie-sleep lies horizontally in the lower half, head on the left. */
const POSE_TRANSFORMS: Record<PoseId, string> = {
  stand: '',
  sleepy: 'rotate(-3 200 590)',
  cook: '',
  'sit-laptop': 'translate(0 40)',
  'lie-sleep': 'translate(15 630) scale(0.62) rotate(-90)',
};

const SVG_NS = 'http://www.w3.org/2000/svg';
type Attrs = Record<string, string | number>;

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  children: SVGElement[] = [],
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}

const isZoneId = (value: string | null | undefined): value is ZoneId =>
  value !== null && value !== undefined && (ZONE_IDS as readonly string[]).includes(value);

function buildFigure(): SVGGElement {
  const arm = (zone: ZoneId, x: number, angle: number, handX: number): SVGGElement =>
    svg('g', { 'data-zone': zone }, [
      svg('rect', {
        class: 'sr-char__top',
        x,
        y: 280,
        width: 38,
        height: 150,
        rx: 19,
        transform: `rotate(${angle} ${x + 19} 285)`,
      }),
      svg('circle', { class: 'sr-char__skin', cx: handX, cy: 440, r: 21 }),
    ]);

  return svg('g', { class: 'sr-char__figure' }, [
    svg('circle', { class: 'sr-char__hair', cx: 200, cy: 150, r: 118 }),
    svg('g', { 'data-zone': 'body' }, [
      svg('rect', { class: 'sr-char__bottom', x: 152, y: 455, width: 40, height: 120, rx: 18 }),
      svg('rect', { class: 'sr-char__bottom', x: 208, y: 455, width: 40, height: 120, rx: 18 }),
      svg('rect', {
        class: 'sr-char__top sr-char__torso',
        x: 128,
        y: 262,
        width: 144,
        height: 215,
        rx: 48,
      }),
      svg('rect', {
        class: 'sr-char__blanket',
        'data-prop': 'lie-sleep',
        x: 96,
        y: 300,
        width: 208,
        height: 300,
        rx: 40,
      }),
    ]),
    // The character's right hand is on the viewer's left.
    arm('hand-right', 100, 8, 106),
    arm('hand-left', 262, -8, 294),
    svg('g', { 'data-zone': 'feet' }, [
      svg('ellipse', { class: 'sr-char__shoe', cx: 170, cy: 578, rx: 32, ry: 12 }),
      svg('ellipse', { class: 'sr-char__shoe', cx: 230, cy: 578, rx: 32, ry: 12 }),
    ]),
    svg('g', { 'data-zone': 'face' }, [
      svg('ellipse', { class: 'sr-char__skin', cx: 200, cy: 182, rx: 100, ry: 92 }),
      svg('g', { class: 'sr-char__eyes-open' }, [
        svg('ellipse', { class: 'sr-char__eye', cx: 160, cy: 192, rx: 9, ry: 12 }),
        svg('ellipse', { class: 'sr-char__eye', cx: 240, cy: 192, rx: 9, ry: 12 }),
      ]),
      svg('path', {
        class: 'sr-char__line sr-char__eyes-closed',
        d: 'M148 194q12 9 24 0M228 194q12 9 24 0',
      }),
      svg('path', { class: 'sr-char__line', d: 'M140 158h36M224 158h36' }),
      svg('ellipse', { class: 'sr-char__blush', cx: 138, cy: 226, rx: 16, ry: 9 }),
      svg('ellipse', { class: 'sr-char__blush', cx: 262, cy: 226, rx: 16, ry: 9 }),
      svg('path', { class: 'sr-char__line', d: 'M186 232q14 10 28 0' }),
      svg('g', { class: 'sr-char__glasses' }, [
        svg('rect', {
          class: 'sr-char__glasses-rim',
          x: 132,
          y: 172,
          width: 56,
          height: 40,
          rx: 14,
        }),
        svg('rect', {
          class: 'sr-char__glasses-rim',
          x: 212,
          y: 172,
          width: 56,
          height: 40,
          rx: 14,
        }),
        svg('path', {
          class: 'sr-char__glasses-top',
          d: 'M134 174h52M214 174h52M186 180q14-8 28 0',
        }),
      ]),
    ]),
    svg('g', { 'data-zone': 'head' }, [
      svg('path', {
        class: 'sr-char__hair',
        d: 'M84 150C84 70 140 32 200 32s116 38 116 118c-24-28-62-40-104-38l-12 8-12-8c-42-2-80 10-104 38Z',
      }),
      svg('g', { class: 'sr-char__chef-hat' }, [
        svg('rect', { x: 140, y: 30, width: 120, height: 34, rx: 8 }),
        svg('circle', { cx: 160, cy: 18, r: 30 }),
        svg('circle', { cx: 200, cy: 8, r: 34 }),
        svg('circle', { cx: 240, cy: 18, r: 30 }),
      ]),
    ]),
  ]);
}

function buildProps(): { back: SVGGElement; front: SVGGElement } {
  const back = svg('g', { class: 'sr-char__props' }, [
    svg('ellipse', {
      class: 'sr-char__pillow',
      'data-prop': 'lie-sleep',
      cx: 110,
      cy: 560,
      rx: 88,
      ry: 24,
    }),
  ]);
  const front = svg('g', { class: 'sr-char__props' }, [
    svg('g', { 'data-prop': 'sit-laptop' }, [
      svg('rect', { class: 'sr-char__laptop', x: 122, y: 420, width: 156, height: 92, rx: 8 }),
      svg('rect', { class: 'sr-char__laptop-base', x: 104, y: 508, width: 192, height: 14, rx: 6 }),
    ]),
    svg('g', { 'data-prop': 'cook' }, [
      svg('path', { class: 'sr-char__ladle', d: 'M300 440l-30 70' }),
      svg('rect', { class: 'sr-char__pot', x: 236, y: 500, width: 128, height: 70, rx: 16 }),
    ]),
    svg('g', { 'data-prop': 'lie-sleep', class: 'sr-char__zs' }, [
      svg('text', { class: 'sr-char__z', x: 170, y: 420 }, []),
      svg('text', { class: 'sr-char__z', x: 196, y: 392 }, []),
      svg('text', { class: 'sr-char__z', x: 222, y: 364 }, []),
    ]),
  ]);
  for (const z of front.querySelectorAll('.sr-char__z')) z.textContent = 'z';
  return { back, front };
}

/** Mounts the placeholder chibi into `host`. */
export function createCharacter(
  host: HTMLElement,
  opts: { reducedMotion: boolean; appearance?: Partial<Appearance> },
): CharacterController {
  const look = { ...DEFAULT_APPEARANCE, ...opts.appearance };
  const props = buildProps();
  const pose = svg('g', { class: 'sr-char__pose' }, [buildFigure()]);
  const reactionLayer = svg('g', { class: 'sr-char__reaction' }, [props.back, pose, props.front]);
  const root = svg(
    'svg',
    {
      class: 'sr-char',
      viewBox: `0 0 ${CHARACTER_VIEWBOX.width} ${CHARACTER_VIEWBOX.height}`,
      role: 'img',
      'aria-label': 'Chibi character',
      'data-testid': TEST_IDS.character,
    },
    [reactionLayer],
  );
  root.style.setProperty('--sr-char-skin', look.skin);
  root.style.setProperty('--sr-char-hair', look.hairColor);
  root.style.setProperty('--sr-char-eye', look.eyeColor);
  root.classList.toggle('has-glasses', look.glasses);
  root.classList.toggle('is-reduced-motion', opts.reducedMotion);
  host.append(root);

  const listeners = new Set<(e: InteractionEvent) => void>();
  root.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('[data-zone]') : null;
    const zone = target?.getAttribute('data-zone');
    if (!isZoneId(zone)) return;
    for (const cb of [...listeners]) cb({ zone, gesture: 'tap' });
  });

  let current: Animation | null = null;

  const controller: CharacterController = {
    element: root,
    setPose(next) {
      root.dataset.pose = next;
      const transform = POSE_TRANSFORMS[next];
      if (transform) pose.setAttribute('transform', transform);
      else pose.removeAttribute('transform');
    },
    setOutfit(outfit) {
      const [top, bottom] = OUTFIT_COLORS[outfit];
      root.dataset.outfit = outfit;
      root.style.setProperty('--sr-char-top', top);
      root.style.setProperty('--sr-char-bottom', bottom);
    },
    play(reaction: ReactionId) {
      current?.cancel();
      current = null;
      if (typeof reactionLayer.animate !== 'function') return Promise.resolve();
      const asleep = reaction === 'turn-over' || reaction === 'sleep-mumble';
      const amplitude = opts.reducedMotion ? 0.3 : 1;
      const keyframes = asleep
        ? [
            { transform: 'translateX(0)' },
            { transform: `translateX(${-6 * amplitude}px)` },
            { transform: `translateX(${6 * amplitude}px)` },
            { transform: 'translateX(0)' },
          ]
        : [
            { transform: 'translateY(0)' },
            { transform: `translateY(${-28 * amplitude}px)` },
            { transform: 'translateY(0)' },
          ];
      const animation = reactionLayer.animate(keyframes, {
        duration: asleep ? 700 : 450,
        easing: 'ease-in-out',
      });
      current = animation;
      return new Promise<void>((resolve) => {
        const done = (): void => {
          if (current === animation) current = null;
          resolve();
        };
        animation.addEventListener('finish', done);
        animation.addEventListener('cancel', done);
      });
    },
    onInteract(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    setPaused(paused) {
      root.classList.toggle('is-paused', paused);
    },
    destroy() {
      current?.cancel();
      listeners.clear();
      root.remove();
    },
  };
  controller.setPose('stand');
  controller.setOutfit('casual-jacket');
  return controller;
}

/** Small wardrobe icon of `outfit` (placeholder: a shirt in the outfit colours). */
export function createOutfitThumbnail(outfit: OutfitId): SVGSVGElement {
  const [top, bottom] = OUTFIT_COLORS[outfit];
  return svg(
    'svg',
    { class: 'sr-outfit-thumb', viewBox: '0 0 100 100', 'aria-hidden': 'true', focusable: 'false' },
    [
      svg('rect', { x: 34, y: 74, width: 32, height: 18, rx: 4, fill: bottom }),
      svg('path', {
        d: 'M34 14 14 26l8 16 10-5v41h36V37l10 5 8-16-20-12c-3 6-8 9-16 9s-13-3-16-9Z',
        fill: top,
        stroke: '#4a3b47',
        'stroke-opacity': 0.35,
        'stroke-width': 2,
        'stroke-linejoin': 'round',
      }),
    ],
  );
}

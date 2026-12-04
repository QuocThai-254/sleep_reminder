/**
 * Vector overlays drawn over the raster sprites (ADR-017): small pastel shapes in the art's palette,
 * each centred on (0, 0) in character viewBox units so reactions can place and animate them.
 */
import type { Point } from './sprites';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Outline colour of the overlays, matching the line art of the sprites. */
export const INK = '#4b3434';

type Attrs = Record<string, string | number>;

export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  children: readonly SVGElement[] = [],
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}

const group = (children: readonly SVGElement[], attrs: Attrs = {}): SVGGElement =>
  svgEl('g', attrs, children);

const outline = (width = 1.6): Attrs => ({
  stroke: INK,
  'stroke-width': width,
  'stroke-linejoin': 'round',
  'stroke-linecap': 'round',
});

export function sparkle(size = 1, fill = '#fff4b8'): SVGGElement {
  return group(
    [
      svgEl('path', {
        d: 'M0-10C1.3-2.8 2.8-1.3 10 0 2.8 1.3 1.3 2.8 0 10-1.3 2.8-2.8 1.3-10 0-2.8-1.3-1.3-2.8 0-10Z',
        fill,
        stroke: '#d99a2b',
        'stroke-width': 1.4,
        'stroke-linejoin': 'round',
      }),
    ],
    { transform: `scale(${size})` },
  );
}

export function heart(size = 1, fill = '#ff8fb1'): SVGGElement {
  return group(
    [
      svgEl('path', {
        d: 'M0 11C-7 6-11 2.5-11-2-11-5.8-8.2-8-5.2-8-2.8-8-1.1-6.7 0-4.9 1.1-6.7 2.8-8 5.2-8 8.2-8 11-5.8 11-2 11 2.5 7 6 0 11Z',
        fill,
        ...outline(1.5),
      }),
      svgEl('ellipse', { cx: -5, cy: -3.5, rx: 2.4, ry: 1.6, fill: '#fff', opacity: 0.8 }),
    ],
    { transform: `scale(${size})` },
  );
}

/** Rosy cheek with three shy strokes. */
export function blush(size = 1): SVGGElement {
  return group(
    [
      svgEl('ellipse', { rx: 15, ry: 8, fill: '#ff8fae', opacity: 0.55 }),
      svgEl('path', {
        d: 'M-9 3.5l4-7M-2 3.5l4-7M5 3.5l4-7',
        stroke: '#e0577f',
        'stroke-width': 1.7,
        'stroke-linecap': 'round',
        fill: 'none',
      }),
    ],
    { transform: `scale(${size})` },
  );
}

/** A cheek puffed out: rosy fill and a bulge line on the outer side (`side` −1 = screen left). */
export function puffedCheek(side: -1 | 1): SVGGElement {
  return group([
    svgEl('ellipse', { rx: 13, ry: 10, fill: '#ff9db6', opacity: 0.5 }),
    svgEl('path', {
      d: side < 0 ? 'M-9-9Q-19 0-9 9' : 'M9-9Q19 0 9 9',
      fill: 'none',
      ...outline(2),
    }),
  ]);
}

export function sweatDrop(size = 1): SVGGElement {
  return group(
    [
      svgEl('path', {
        d: 'M0-11C3-5 7-1 7 3A7 7 0 0 1-7 3C-7-1-3-5 0-11Z',
        fill: '#cfefff',
        stroke: '#5a9bd1',
        'stroke-width': 1.5,
      }),
      svgEl('ellipse', { cx: -2.5, cy: 3, rx: 1.6, ry: 2.6, fill: '#fff', opacity: 0.9 }),
    ],
    { transform: `scale(${size})` },
  );
}

export function exclaim(): SVGGElement {
  return group([
    svgEl('path', { d: 'M-15-14l-5-4M15-14l5-4M-17-2h-6M17-2h6', fill: 'none', ...outline(2.2) }),
    svgEl('rect', { x: -4, y: -22, width: 8, height: 20, rx: 4, fill: '#ff6f7d', ...outline(1.5) }),
    svgEl('circle', { cy: 5, r: 4.2, fill: '#ff6f7d', ...outline(1.5) }),
  ]);
}

export function star(size = 1): SVGGElement {
  return group(
    [
      svgEl('path', {
        d: 'M0-10 2.9-3.6 10-3.1 4.6 1.6 6.2 8.6 0 4.9-6.2 8.6-4.6 1.6-10-3.1-2.9-3.6Z',
        fill: '#ffd66e',
        stroke: '#c4891a',
        'stroke-width': 1.4,
        'stroke-linejoin': 'round',
      }),
    ],
    { transform: `scale(${size})` },
  );
}

export function note(size = 1, fill = '#b9a2ff'): SVGGElement {
  return group(
    [
      svgEl('path', { d: 'M2 5V-11Q8-9 10-4', fill: 'none', ...outline(1.8) }),
      svgEl('ellipse', {
        cx: -2,
        cy: 6,
        rx: 5,
        ry: 3.8,
        transform: 'rotate(-20 -2 6)',
        fill,
        ...outline(1.5),
      }),
    ],
    { transform: `scale(${size})` },
  );
}

/** Cross-shaped "annoyed" mark. */
export function angerMark(): SVGGElement {
  return group([
    svgEl('path', {
      d: 'M-10-3Q-3-3-3-10M3-10Q3-3 10-3M10 3Q3 3 3 10M-3 10Q-3 3-10 3',
      fill: 'none',
      stroke: '#ff5d73',
      'stroke-width': 3.4,
      'stroke-linecap': 'round',
    }),
  ]);
}

export function puffCloud(size = 1): SVGGElement {
  return group(
    [
      svgEl('circle', { cx: -5, cy: 1, r: 5.5 }),
      svgEl('circle', { cx: 2, cy: -2, r: 6.5 }),
      svgEl('circle', { cx: 7, cy: 3, r: 4.5 }),
    ],
    {
      transform: `scale(${size})`,
      fill: '#fffaf4',
      stroke: '#b9a9a6',
      'stroke-width': 1.3,
    },
  );
}

/** Three short strokes (speed, wave or laughter lines), pointing right; rotate to aim. */
export function lines(length = 14, gap = 7): SVGGElement {
  return group([
    svgEl('path', {
      d: `M0 ${-gap}h${length * 0.7}M0 0h${length}M0 ${gap}h${length * 0.7}`,
      fill: 'none',
      stroke: INK,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      opacity: 0.7,
    }),
  ]);
}

/** Curved motion arcs around a waving hand. */
export function waveArcs(): SVGGElement {
  return group([
    svgEl('path', {
      d: 'M-14-12Q-20 0-14 12M-22-18Q-30 0-22 18',
      fill: 'none',
      stroke: INK,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      opacity: 0.7,
    }),
  ]);
}

export function burst(): SVGGElement {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const angle = (i * Math.PI) / 4;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return `M${(9 * c).toFixed(1)} ${(9 * s).toFixed(1)}L${(19 * c).toFixed(1)} ${(19 * s).toFixed(1)}`;
  });
  return group([
    svgEl('path', {
      d: rays.join(''),
      fill: 'none',
      stroke: '#ffae42',
      'stroke-width': 3,
      'stroke-linecap': 'round',
    }),
    svgEl('circle', { r: 5, fill: '#fff4b8', stroke: '#ffae42', 'stroke-width': 1.5 }),
  ]);
}

export function dust(): SVGGElement {
  return group(
    [
      svgEl('circle', { cx: -6, cy: 0, r: 5 }),
      svgEl('circle', { cx: 2, cy: -3, r: 6 }),
      svgEl('circle', { cx: 8, cy: 1, r: 4 }),
    ],
    { fill: '#efe4d6', stroke: '#c9b8a2', 'stroke-width': 1.2, opacity: 0.95 },
  );
}

/** A "z" drawn as a path (no font needed), with a light rim so it reads on dark scenes. */
export function zGlyph(size = 1): SVGGElement {
  const d = 'M-6-6H6L-6 6H6';
  return group(
    [
      svgEl('path', {
        d,
        fill: 'none',
        stroke: '#fff',
        'stroke-width': 6,
        'stroke-linejoin': 'round',
        'stroke-linecap': 'round',
        opacity: 0.9,
      }),
      svgEl('path', {
        d,
        fill: 'none',
        stroke: '#8d78d6',
        'stroke-width': 3,
        'stroke-linejoin': 'round',
        'stroke-linecap': 'round',
      }),
    ],
    { transform: `scale(${size})` },
  );
}

/** Small speech puff with three dots that appear one after another (`.sr-fx-dot`). */
export function mumble(): SVGGElement {
  return group([
    svgEl('path', {
      d: 'M-20 0C-20-9-11-14 0-14S20-9 20 0 11 14 0 14C-3 14-6 13.5-8.5 12.5L-17 17-14.5 9.5C-18 7-20 4-20 0Z',
      fill: '#fffaf4',
      ...outline(1.6),
    }),
    svgEl('circle', { class: 'sr-fx-dot', cx: -8, r: 2.4, fill: INK }),
    svgEl('circle', { class: 'sr-fx-dot', cx: 0, r: 2.4, fill: INK }),
    svgEl('circle', { class: 'sr-fx-dot', cx: 8, r: 2.4, fill: INK }),
  ]);
}

export function steam(size = 1): SVGGElement {
  const d = 'M0 0C-6-6 6-11 0-17S6-28 0-34';
  return group(
    [
      // A soft lilac rim keeps the white wisp visible on light walls.
      svgEl('path', {
        d,
        fill: 'none',
        stroke: '#8f86b0',
        'stroke-width': 7.5,
        'stroke-linecap': 'round',
        opacity: 0.7,
      }),
      svgEl('path', {
        d,
        fill: 'none',
        stroke: '#fff',
        'stroke-width': 4,
        'stroke-linecap': 'round',
      }),
    ],
    { transform: `scale(${size})` },
  );
}

/** Milk-tea cup with a straw and pearls. */
export function teaCup(): SVGGElement {
  return group([
    svgEl('path', {
      d: 'M5-15 10-31',
      fill: 'none',
      stroke: '#ff8fb1',
      'stroke-width': 4,
      'stroke-linecap': 'round',
    }),
    svgEl('path', {
      d: 'M-12-13H12L9.5 13Q9 17 5 17H-5Q-9 17-9.5 13Z',
      fill: '#f8e2c8',
      ...outline(1.6),
    }),
    svgEl('path', { d: 'M-10.6 0H10.6L9.5 13Q9 17 5 17H-5Q-9 17-9.5 13Z', fill: '#d9a674' }),
    svgEl('path', { d: 'M-14-15H14', fill: 'none', ...outline(3.4) }),
    svgEl('circle', { cx: -4, cy: 11, r: 2.2, fill: INK }),
    svgEl('circle', { cx: 2, cy: 12.5, r: 2.2, fill: INK }),
    svgEl('circle', { cx: 6, cy: 9, r: 2.2, fill: INK }),
    svgEl('path', {
      d: 'M-12-13H12L9.5 13Q9 17 5 17H-5Q-9 17-9.5 13Z',
      fill: 'none',
      ...outline(1.6),
    }),
  ]);
}

export function pillow(): SVGGElement {
  return group([
    svgEl('path', {
      d: 'M-24-12Q-26-16-21-16Q0-13 21-16Q26-16 24-12Q21 0 24 12Q26 16 21 16Q0 13-21 16Q-26 16-24 12Q-21 0-24-12Z',
      fill: '#f6efff',
      ...outline(1.8),
    }),
    svgEl('path', { d: 'M-16-4Q0-1 16-4', fill: 'none', stroke: '#c9b3ef', 'stroke-width': 2 }),
  ]);
}

/** Dizzy swirl drawn over one lens of the glasses. */
export function swirlEye(size = 1): SVGGElement {
  return group(
    [
      svgEl('circle', { r: 12.5, fill: '#fffdf8', opacity: 0.92 }),
      svgEl('path', {
        d: 'M0 0C0-2.2 3.2-2.2 3.2 0S0 4.6-3 3.6-6.4-3 0-5.2 8.6-1.8 7.8 3.4 1 9.6-3.6 8.8',
        fill: 'none',
        stroke: INK,
        'stroke-width': 2,
        'stroke-linecap': 'round',
      }),
    ],
    { transform: `scale(${size})` },
  );
}

/** Offsets that place a point relative to another, in viewBox units. */
export const offset = (from: Point, dx: number, dy: number): Point => [from[0] + dx, from[1] + dy];

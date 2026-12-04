/**
 * Ambient overlays (session 03, PROJECT AC6.1): code-driven light and life on top of the painted
 * backgrounds. Every moving part animates `transform`/`opacity` only (individual `translate`, `rotate`
 * and `scale` properties); sizes and paths use container units of the board (`cqw`/`cqh`).
 * Random-looking placement is seeded per background, so every render of a scene is identical.
 */
import { BOARD_ASPECT, imageUrl, type FxSpec } from './backgrounds';

/** Light colours as `r g b` for `rgb(var(--sr-fx-rgb) / alpha)`. */
const TONES: Readonly<Record<string, string>> = {
  warm: '255 196 120',
  amber: '255 176 92',
  sun: '255 238 196',
  moon: '200 216 255',
  white: '255 250 240',
  red: '255 118 92',
};

type Rand = () => number;

/** Small deterministic generator (FNV-1a hash feeding mulberry32). */
function seeded(text: string): Rand {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value: number, digits = 3): string => String(Number(value.toFixed(digits)));
const pct = (fraction: number): string => `${round(fraction * 100)}%`;
const between = (rand: Rand, min: number, max: number): number => min + rand() * (max - min);

function div(className: string): HTMLDivElement {
  const node = document.createElement('div');
  node.className = className;
  return node;
}

function setVars(node: HTMLElement, vars: Record<string, string | number>): void {
  for (const [name, value] of Object.entries(vars)) {
    node.style.setProperty(`--${name}`, typeof value === 'number' ? round(value) : value);
  }
}

/** Positions `node` by its top-left corner and size, in board fractions. */
function rect(node: HTMLElement, x: number, y: number, w: number, h: number): HTMLElement {
  node.style.left = pct(x);
  node.style.top = pct(y);
  node.style.width = pct(w);
  node.style.height = pct(h);
  return node;
}

/** Negative delay: the loop starts part-way through, so several copies never move in step. */
const offset = (node: HTMLElement, seconds: number): void => {
  node.style.animationDelay = `${round(-Math.abs(seconds), 2)}s`;
};

const tone = (spec: FxSpec, fallback = 'warm'): string =>
  TONES[spec.tone ?? fallback] ?? (TONES[fallback] as string);

type Builder = (spec: FxSpec, rand: Rand) => HTMLElement | null;

/** Soft round light: lamps, bulbs, the sun or the moon. */
const glow: Builder = (spec) => {
  const node = div(`sr-fx-glow sr-fx-glow--${spec.mode ?? 'steady'}`);
  node.style.left = pct(spec.x ?? 0);
  node.style.top = pct(spec.y ?? 0);
  node.style.width = pct((spec.r ?? 0) * 2);
  setVars(node, { 'sr-fx-rgb': tone(spec), 'sr-fx-max': spec.opacity ?? 1 });
  offset(node, spec.delay ?? 0);
  return node;
};

/** A soft fan of light from the apex (x, y): sun rays, window light, moonlight. */
const beam: Builder = (spec) => {
  const length = spec.h ?? 0;
  const half = (spec.spread ?? 0) / 2;
  const soft = Math.max(3, half * 0.7);
  // The box must hold the fan at its far end; lengths along y are converted to board-width units.
  const halfWidth = (length / BOARD_ASPECT) * Math.tan(((half + soft) * Math.PI) / 180);
  const node = rect(
    div('sr-fx-beam'),
    (spec.x ?? 0) - halfWidth,
    spec.y ?? 0,
    halfWidth * 2,
    length,
  );
  node.style.transform = `rotate(${round(-(spec.angle ?? 0), 2)}deg)`;
  setVars(node, {
    'sr-fx-rgb': tone(spec, 'sun'),
    'sr-beam-from': `${round(180 - half - soft, 2)}deg`,
    'sr-beam-soft': `${round(soft, 2)}deg`,
    'sr-beam-core': `${round(soft + half * 2, 2)}deg`,
    'sr-beam-end': `${round(soft * 2 + half * 2, 2)}deg`,
  });
  offset(node, spec.delay ?? 0);
  return node;
};

/** Twinkling halos on the bulbs painted in the picture (fairy lights, string lights). */
const bulbs: Builder = (spec, rand) => {
  const group = div('sr-fx-group');
  for (const point of spec.points ?? []) {
    const node = div('sr-fx-bulb');
    node.style.left = pct(point.x);
    node.style.top = pct(point.y);
    node.style.width = pct((spec.r ?? 0) * 2);
    setVars(node, {
      'sr-fx-rgb': tone(spec, 'amber'),
      'sr-fx-dur': `${round(between(rand, 1.8, 3.4), 2)}s`,
    });
    offset(node, rand() * 3);
    group.append(node);
  }
  return group;
};

/** Points scattered in the spec's rectangle. */
function scatter(spec: FxSpec, rand: Rand, className: string, count: number): HTMLElement[] {
  const { x = 0, y = 0, w = 0, h = 0 } = spec;
  return Array.from({ length: count }, () => {
    const node = div(className);
    node.style.left = pct(x + rand() * w);
    node.style.top = pct(y + rand() * h);
    return node;
  });
}

const stars: Builder = (spec, rand) => {
  const group = div('sr-fx-group');
  for (const node of scatter(spec, rand, 'sr-fx-star', spec.n ?? 5)) {
    node.style.width = pct(between(rand, 0.012, 0.022));
    setVars(node, { 'sr-fx-dur': `${round(between(rand, 2.2, 4), 2)}s` });
    offset(node, rand() * 4);
    group.append(node);
  }
  return group;
};

/** Dust motes drifting slowly in a sunbeam. */
const motes: Builder = (spec, rand) => {
  const group = div('sr-fx-group');
  for (const node of scatter(spec, rand, 'sr-fx-mote', spec.n ?? 8)) {
    node.style.width = pct(between(rand, 0.004, 0.008));
    setVars(node, {
      'sr-fx-rgb': tone(spec, 'sun'),
      'sr-fx-dx': between(rand, -2.5, 2.5),
      'sr-fx-dy': between(rand, -7, -3),
      'sr-fx-dur': `${round(between(rand, 7, 12), 2)}s`,
    });
    offset(node, rand() * 12);
    group.append(node);
  }
  return group;
};

/** Bougainvillea petals tumbling down. */
const petals: Builder = (spec, rand) => {
  const group = div('sr-fx-group');
  const { y = 0, h = 0 } = spec;
  for (const node of scatter(spec, rand, 'sr-fx-petal', spec.n ?? 6)) {
    node.style.top = pct(y + rand() * h * 0.2);
    node.style.width = pct(between(rand, 0.012, 0.018));
    const leaf = div('sr-fx-petal__leaf');
    setVars(node, {
      'sr-fx-dx': between(rand, -10, 4),
      'sr-fx-dy': h * 100 * between(rand, 0.7, 1),
      'sr-fx-rot': `${round(between(rand, 200, 540))}deg`,
      'sr-fx-dur': `${round(between(rand, 9, 15), 2)}s`,
    });
    offset(node, rand() * 15);
    offset(leaf, rand() * 3);
    node.append(leaf);
    group.append(node);
  }
  return group;
};

/** Small birds crossing the sky now and then. */
const birds: Builder = (spec, rand) => {
  const group = div('sr-fx-group');
  const { x = 0, y = 0, w = 0, h = 0 } = spec;
  const lead = rand() * 26;
  for (let i = 0; i < (spec.n ?? 3); i++) {
    const node = div('sr-fx-bird');
    node.style.left = pct(x - 0.03 * i);
    node.style.top = pct(y + rand() * h);
    node.style.width = pct(between(rand, 0.022, 0.03));
    setVars(node, { 'sr-fx-fly': (w + 0.06) * 100 });
    offset(node, lead + i * 0.35);
    const wing = div('sr-fx-bird__wings');
    offset(wing, rand());
    node.append(wing);
    group.append(node);
  }
  return group;
};

/** Clouds drifting past a window (clipped to the glass). */
const clouds: Builder = (spec, rand) => {
  const { x = 0, y = 0, w = 0, h = 0 } = spec;
  const pane = rect(div('sr-fx-pane'), x, y, w, h);
  const count = spec.n ?? 2;
  for (let i = 0; i < count; i++) {
    const node = div('sr-fx-cloud');
    node.style.top = pct(between(rand, 0.05, 0.55));
    node.style.width = pct(between(rand, 0.45, 0.65));
    const duration = between(rand, 80, 120);
    setVars(node, { 'sr-fx-dur': `${round(duration, 1)}s` });
    offset(node, (spec.delay ?? 0) + (duration * (i + rand() * 0.5)) / count);
    pane.append(node);
  }
  return pane;
};

/** Monitor glow: the screen content slowly changes colour. */
const screen: Builder = (spec) => {
  const { x = 0, y = 0, w = 0, h = 0 } = spec;
  const node = rect(div('sr-fx-screen'), x, y, w, h);
  offset(node, spec.delay ?? 0);
  return node;
};

/** Steam wisps rising from a cup or pot whose rim is at (x, y). */
const steam: Builder = (spec, rand) => {
  const { x = 0, y = 0, w = 0, h = 0 } = spec;
  const column = rect(div('sr-fx-steam'), x - w / 2, y - h, w, h);
  const size = w * 0.7;
  // Rise as a percentage of the wisp's own size (both measured in board-width units).
  const rise = (h / BOARD_ASPECT / size) * 100;
  for (let i = 0; i < 4; i++) {
    const wisp = div('sr-fx-wisp');
    wisp.style.width = pct(0.7);
    setVars(wisp, {
      'sr-fx-rise': `${round(-rise)}%`,
      'sr-fx-dx': `${round(between(rand, -40, 40))}%`,
    });
    offset(wisp, (spec.delay ?? 0) + i * 0.82);
    column.append(wisp);
  }
  return column;
};

/** Far-away headlights and tail lights moving along a road. */
const traffic: Builder = (spec, rand) => {
  const { x = 0, y = 0, w = 0, h = 0 } = spec;
  const group = div('sr-fx-group');
  for (let i = 0; i < (spec.n ?? 3); i++) {
    const coming = i % 2 === 0;
    const node = div(`sr-fx-car sr-fx-car--${coming ? 'head' : 'tail'}`);
    node.style.left = pct(coming ? x + w : x);
    node.style.top = pct(coming ? y : y + h);
    node.style.width = pct(between(rand, 0.012, 0.018));
    setVars(node, {
      'sr-fx-run': (coming ? -w : w) * 100,
      'sr-fx-climb': (coming ? h : -h) * 100,
      'sr-fx-dur': `${round(between(rand, 5, 9), 2)}s`,
    });
    offset(node, rand() * 9);
    group.append(node);
  }
  return group;
};

/** Light of a passing motorbike sweeping over the pavement. */
const sweep: Builder = (spec) => {
  const { x = 0, y = 0, w = 0, h = 0 } = spec;
  const lane = rect(div('sr-fx-lane'), x, y, w, h);
  const light = div('sr-fx-sweep');
  offset(light, spec.delay ?? 0);
  lane.append(light);
  return lane;
};

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Counter for the ids of the leaf gradients. */
let paintCount = 0;

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  return node;
}

/**
 * One leafy twig in SVG units: leaves along a gently curved line in +x, `length` long, alternating
 * sides and smaller toward the tip, with one leaf at the tip. `fill` paints them (a soft-edged gradient).
 */
function twig(rand: Rand, x: number, y: number, length: number, fill: string): SVGGElement {
  const group = svg('g', {
    transform: `translate(${round(x, 1)} ${round(y, 1)}) rotate(${round(between(rand, 0, 360), 1)})`,
    fill,
  });
  const bend = between(rand, -0.2, 0.2) * length;
  const count = Math.round(between(rand, 6, 9));
  for (let i = 0; i <= count; i++) {
    const tip = i === count;
    const t = tip ? 1 : 0.12 + (0.8 * i) / count;
    // Along the quadratic curve from (0, 0) to (length, 0): y(t) = 4 · bend · t (1 − t).
    const px = t * length;
    const py = 4 * bend * t * (1 - t);
    const size = length * between(rand, 0.3, 0.4) * (1 - 0.3 * t);
    const angle = tip ? 0 : (i % 2 === 0 ? 1 : -1) * between(rand, 30, 58);
    const rad = (angle * Math.PI) / 180;
    const cx = px + (Math.cos(rad) * size) / 2;
    const cy = py + (Math.sin(rad) * size) / 2;
    group.append(
      svg('ellipse', {
        cx: round(cx, 1),
        cy: round(cy, 1),
        rx: round(size / 2, 1),
        ry: round(size * between(rand, 0.21, 0.27), 1),
        transform: `rotate(${round(angle, 1)} ${round(cx, 1)} ${round(cy, 1)})`,
      }),
    );
  }
  return group;
}

interface CanopyOptions {
  twigs: number;
  /** Twig length as a fraction of the board width. */
  size: number;
  /** Seconds for one swing (the animation alternates). */
  dur: readonly [number, number];
  /** Swing amplitude: translation in % of the board, rotation in degrees. */
  move: number;
  turn: number;
}

/** One layer of twig shadows over the spec's rectangle (placed in its light group), swinging as a whole. */
function canopy(spec: FxSpec, rand: Rand, opts: CanopyOptions): HTMLElement {
  const { w = 0, h = 0 } = spec;
  // A margin so the twigs near the edges can swing in; lengths in board-width units.
  const margin = opts.size * 0.6;
  const width = w + margin * 2;
  const height = h / BOARD_ASPECT + margin * 2;
  const node = rect(
    div('sr-fx-canopy'),
    -margin / w,
    -(margin * BOARD_ASPECT) / h,
    width / w,
    (height * BOARD_ASPECT) / h,
  );
  // SVG units: 1000 per board width, in both directions.
  const art = svg('svg', {
    viewBox: `0 0 ${round(width * 1000, 1)} ${round(height * 1000, 1)}`,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  // Soft edges come from the paint, not a blur filter: the compositor would re-apply a filter on every
  // frame of the sway, which is slow without a fast GPU. The id is unique also while two copies of a
  // painting cross-fade.
  const id = `sr-fx-leaf-${++paintCount}`;
  const soft = svg('radialGradient', { id });
  soft.append(
    svg('stop', { offset: 0.3, 'stop-color': 'currentColor' }),
    svg('stop', { offset: 1, 'stop-color': 'currentColor', 'stop-opacity': 0 }),
  );
  const defs = svg('defs', {});
  defs.append(soft);
  const twigs = svg('g', {});
  for (let i = 0; i < opts.twigs; i++) {
    twigs.append(
      twig(
        rand,
        (margin + rand() * w) * 1000,
        (margin + (rand() * h) / BOARD_ASPECT) * 1000,
        opts.size * 1000 * between(rand, 0.75, 1.25),
        `url(#${id})`,
      ),
    );
  }
  art.append(defs, twigs);
  node.append(art);
  setVars(node, {
    'sr-fx-dx': opts.move * between(rand, 0.6, 1),
    'sr-fx-dy': opts.move * between(rand, 0.3, 0.6) * BOARD_ASPECT,
    'sr-fx-rot': `${round(opts.turn * between(rand, 0.6, 1) * (rand() < 0.5 ? -1 : 1), 2)}deg`,
    'sr-fx-dur': `${round(between(rand, opts.dur[0], opts.dur[1]), 2)}s`,
  });
  offset(node, rand() * opts.dur[1] * 2);
  return node;
}

/**
 * Shadows of leaves swaying in the light patches of the painting (sun through a window or trees,
 * moonlight, a street lamp): soft twigs in the painted shade colour (`shade`), multiplied over the
 * painting inside the spec's rectangle and masked by the light map `file` (it covers the whole board),
 * so they only fall where the painting is lit. A slow sway and a quicker flutter run out of step, so
 * some leaves are always moving. `opacity` is the strength, `size` the twig length (board-width
 * fraction), `n` the twigs of the slow layer.
 */
const leaves: Builder = (spec, rand) => {
  const url = spec.file ? imageUrl(spec.file) : null;
  if (!url) return null;
  const { x = 0, y = 0, w = 0, h = 0 } = spec;
  const light = rect(div('sr-fx-light'), x, y, w, h);
  const mask = `url("${url}")`;
  // The light map is the size of the board: place its origin at the board's top-left corner.
  const origin = `${round(-x * 100)}cqw ${round(-y * 100)}cqh`;
  for (const prefix of ['-webkit-', '']) {
    light.style.setProperty(`${prefix}mask-image`, mask);
    light.style.setProperty(`${prefix}mask-position`, origin);
  }
  light.style.opacity = round(spec.opacity ?? 0.6);
  light.style.color = `rgb(${spec.shade ?? '128 116 104'})`;
  const twigs = spec.n ?? 8;
  const size = spec.size ?? 0.16;
  light.append(
    canopy(spec, rand, { twigs, size, dur: [3.2, 4.4], move: 1.6, turn: 1.4 }),
    canopy(spec, rand, {
      twigs: Math.ceil(twigs * 0.6),
      size: size * 0.75,
      dur: [1, 1.4],
      move: 0.5,
      turn: 1.3,
    }),
  );
  return light;
};

/**
 * A girl cycling down the street toward the viewer: the rider sits at the ground point where the sprite
 * is `size` high and the CSS animation moves her along the line to the vanishing point, shrinking with
 * the distance (`translate` and `scale` only, see `sr-fx-cyclist` in scenes.css).
 */
const cyclist: Builder = (spec) => {
  const url = spec.file ? imageUrl(spec.file) : null;
  const [near, vanish] = spec.points ?? [];
  if (!url || !near || !vanish) return null;
  const { x = 0, y = 0, w = 0, h = 0, size = 0 } = spec;
  const lane = rect(div('sr-fx-lane sr-fx-lane--ride'), x, y, w, h);
  // A zero-size point on the ground; the animation scales it around itself.
  const rider = div('sr-fx-cyclist');
  rider.style.left = pct((near.x - x) / w);
  rider.style.top = pct((near.y - y) / h);
  setVars(rider, {
    'sr-fx-dx': ((vanish.x - near.x) / w) * 100,
    'sr-fx-dy': ((vanish.y - near.y) / h) * 100,
  });
  const body = div('sr-fx-cyclist__body');
  body.style.height = `${round((size / h) * 100)}cqh`;
  const img = document.createElement('img');
  img.className = 'sr-fx-cyclist__img';
  img.src = url;
  img.alt = '';
  img.decoding = 'async';
  img.draggable = false;
  offset(rider, spec.delay ?? 0);
  body.append(img);
  rider.append(body);
  lane.append(rider);
  return lane;
};

const BUILDERS: Readonly<Record<string, Builder>> = {
  glow,
  beam,
  bulbs,
  stars,
  motes,
  petals,
  birds,
  clouds,
  screen,
  steam,
  traffic,
  sweep,
  leaves,
  cyclist,
};

/** The ambient layer of one background; `seedKey` keeps its random-looking layout stable. */
export function buildAmbient(specs: readonly FxSpec[], seedKey: string): HTMLElement {
  const layer = div('sr-fx');
  layer.setAttribute('aria-hidden', 'true');
  specs.forEach((spec, index) => {
    const part = BUILDERS[spec.kind]?.(spec, seeded(`${seedKey}|${index}`));
    if (part) {
      part.classList.add(`sr-fx--${spec.kind}`);
      layer.append(part);
    }
  });
  return layer;
}

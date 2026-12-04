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
  for (let i = 0; i < 3; i++) {
    const wisp = div('sr-fx-wisp');
    wisp.style.width = pct(0.7);
    setVars(wisp, {
      'sr-fx-rise': `${round(-rise)}%`,
      'sr-fx-dx': `${round(between(rand, -40, 40))}%`,
    });
    offset(wisp, (spec.delay ?? 0) + i * 1.1);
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

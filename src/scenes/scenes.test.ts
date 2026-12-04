import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Clock, LightingId, LocationId, PoseId, SceneId, SceneState } from '../contracts';
import { CHARACTER_VIEWBOX, LIGHTING_IDS, LOCATION_IDS, POSE_IDS } from '../contracts';
import { addDays, dayKeyOf, resolveScene } from '../core';
import { setLocale } from '../i18n';
import { buildAmbient } from './ambient';
import {
  BACKGROUNDS,
  BACKGROUND_IDS,
  NATIVE_LIGHTING,
  SCENES,
  backgroundFor,
  fxProblems,
  imageUrl,
} from './backgrounds';
import { POSE_ANCHORS, figureBounds, placeCharacter, slotWidthOf } from './placement';
import { t } from './strings';
import { TINTS, tintOpacity } from './tints';
import {
  FADE_MS,
  IDLE_FALLBACK_MS,
  SCENE_CLOCK_TEST_ID,
  createSceneViewWith,
  nextBackgrounds,
} from './view';
import { clockAngles, clockDateTime, clockText } from './wall-clock';

const ASSETS = join(process.cwd(), 'src', 'assets', 'scenes');
const SCENES_DIR = join(process.cwd(), 'src', 'scenes');
const SEEDS = ['0123456789abcdef0123456789abcdef', 'fe', '42', 'a1b2c3', '9'];

/** Every (location, lighting, pose) the real timeline produces over many days and seeds. */
function producedStates(): SceneState[] {
  const states = new Map<string, SceneState>();
  for (const seed of SEEDS) {
    let day = '2026-12-01';
    for (let d = 0; d < 40; d++, day = addDays(day, 1)) {
      const [y, m, dd] = day.split('-').map(Number) as [number, number, number];
      for (let minute = 0; minute < 24 * 60; minute += 10) {
        const state = resolveScene(new Date(y, m - 1, dd, 0, minute), seed);
        states.set(`${state.location}|${state.lighting}|${state.pose}`, state);
      }
    }
  }
  return [...states.values()];
}

function fakeClock(start: Date): Clock & { set(d: Date): void; jump(): void } {
  let now = start;
  const listeners = new Set<() => void>();
  return {
    now: () => new Date(now.getTime()),
    onJump(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    set(d) {
      now = d;
    },
    jump() {
      for (const cb of [...listeners]) cb();
    },
  };
}

function stateOf(
  scene: SceneId,
  location: LocationId,
  lighting: LightingId,
  pose: PoseId,
  start = new Date(2026, 11, 4, 12, 0),
  end = new Date(2026, 11, 4, 13, 0),
): SceneState {
  return {
    scene,
    location,
    lighting,
    pose,
    defaultOutfit: 'casual-jacket',
    fixedLine: null,
    start,
    end,
    dayKey: dayKeyOf(start),
  };
}

/** Lets queued promise callbacks run. */
async function flush(): Promise<void> {
  for (let i = 0; i < 6; i++) await Promise.resolve();
}

/** A scene view whose images become "ready" only when the test says so, and whose prefetches are recorded. */
function mountView(opts: { reducedMotion?: boolean; at?: Date } = {}) {
  const host = document.createElement('div');
  document.body.append(host);
  const clock = fakeClock(opts.at ?? new Date(2026, 11, 4, 12, 0));
  const pending = new Map<string, (() => void)[]>();
  const prefetches: { url: string; decode: boolean; done: () => void }[] = [];
  const view = createSceneViewWith(
    host,
    { clock, reducedMotion: opts.reducedMotion ?? false },
    {
      ready: (img) =>
        new Promise<void>((resolve) => {
          const id = img.closest('[data-background]')?.getAttribute('data-background') ?? '';
          pending.set(id, [...(pending.get(id) ?? []), resolve]);
        }),
      prefetch: (url, decode) =>
        new Promise<HTMLImageElement | null>((resolve) => {
          prefetches.push({ url, decode, done: () => resolve(null) });
        }),
    },
  );
  const settle = async (id: string): Promise<void> => {
    for (const resolve of pending.get(id) ?? []) resolve();
    await flush();
  };
  const layers = () =>
    [...host.querySelectorAll<HTMLElement>('.sr-scene__back')].map((node) => ({
      id: node.dataset.background,
      shown: node.classList.contains('is-shown'),
    }));
  const root = host.querySelector<HTMLElement>('.sr-scene') as HTMLElement;
  return { host, root, view, clock, settle, layers, pending, prefetches };
}

describe('scene metadata', () => {
  it('has one valid entry per background, with an existing image within the size budget', () => {
    expect(Object.keys(BACKGROUNDS).sort()).toEqual([...BACKGROUND_IDS].sort());
    for (const id of BACKGROUND_IDS) {
      const meta = BACKGROUNDS[id];
      const bytes = statSync(join(ASSETS, meta.file)).size;
      expect(bytes, meta.file).toBeLessThanOrEqual(350 * 1024);
      expect(imageUrl(meta.file), meta.file).toBeTruthy();
      for (const value of [meta.clock.x, meta.clock.y, meta.floor.x, meta.floor.y, meta.light.x]) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
      expect(meta.fx.flatMap(fxProblems), id).toEqual([]);
      if (meta.counter) expect(statSync(join(ASSETS, meta.counter.file)).size).toBeGreaterThan(0);
    }
  });

  it('keeps every wall clock inside the area visible on all supported phones', () => {
    const { x0, x1 } = SCENES.safeArea;
    for (const id of BACKGROUND_IDS) {
      const { x, r } = BACKGROUNDS[id].clock;
      expect(x - r, id).toBeGreaterThanOrEqual(x0);
      expect(x + r, id).toBeLessThanOrEqual(x1);
    }
  });

  it('commits only images that the metadata uses', () => {
    const used = new Set(
      BACKGROUND_IDS.flatMap((id) => {
        const meta = BACKGROUNDS[id];
        return [meta.file, meta.counter?.file, ...meta.fx.map((fx) => fx.file)];
      }),
    );
    const files = readdirSync(ASSETS).filter((f) => f.endsWith('.webp'));
    expect(files.filter((f) => !used.has(f))).toEqual([]);
  });

  it('refers to no external resource', () => {
    const sources = [
      ...readdirSync(SCENES_DIR).map((f) => join(SCENES_DIR, f)),
      join(ASSETS, 'scenes.json'),
    ];
    for (const file of sources) {
      const text = readFileSync(file, 'utf8');
      // The only URLs allowed are XML namespaces inside inline SVG.
      const urls = text.match(/\b(?:https?:)?\/\/[\w.-]+\.[a-z]{2,}[^\s'"`)]*/gi) ?? [];
      expect(
        urls.filter((url) => !url.startsWith('http://www.w3.org/')),
        file,
      ).toEqual([]);
      expect(text, file).not.toMatch(/@import\s+url|fonts\.googleapis|cdn\./i);
    }
  });

  it('maps every location and lighting to a background, the bedroom to its three paintings', () => {
    for (const location of LOCATION_IDS) {
      for (const lighting of LIGHTING_IDS) {
        expect(BACKGROUND_IDS).toContain(backgroundFor(location, lighting));
      }
    }
    expect(backgroundFor('bedroom', 'dark')).toBe('bedroom-dark');
    expect(backgroundFor('bedroom', 'morning')).toBe('bedroom-morning');
    expect(backgroundFor('bedroom', 'night-lamp')).toBe('bedroom-night-lamp');
  });

  it('paints every lighting the timeline produces natively, so no fallback tint is needed', () => {
    for (const state of producedStates()) {
      const id = backgroundFor(state.location, state.lighting);
      expect(NATIVE_LIGHTING[id], `${state.location}/${state.lighting}`).toBe(state.lighting);
    }
  });
});

describe('character placement', () => {
  const produced = producedStates();

  it('covers every (location, pose) the timeline produces, including all three lunch places', () => {
    const pairs = new Set(produced.map((s) => `${s.location}|${s.pose}`));
    for (const pair of [
      'bedroom|lie-sleep',
      'bedroom|sleepy',
      'bedroom|sit-laptop',
      'street-morning|stand',
      'office|stand',
      'cafe|stand',
      'kitchen|cook',
      'night-food-street|stand',
    ]) {
      expect(pairs).toContain(pair);
    }
    for (const state of produced) {
      const box = placeCharacter(
        BACKGROUNDS[backgroundFor(state.location, state.lighting)],
        state.pose,
      );
      for (const value of Object.values(box)) expect(Number.isFinite(value)).toBe(true);
      expect(box.height).toBeGreaterThan(20);
    }
  });

  it('keeps every produced figure inside the visible area and below the top of the board', () => {
    const { x0, x1 } = SCENES.safeArea;
    for (const state of produced) {
      const meta = BACKGROUNDS[backgroundFor(state.location, state.lighting)];
      const bounds = figureBounds(placeCharacter(meta, state.pose), state.pose);
      const label = `${state.location}/${state.pose}`;
      expect(bounds.x0, label).toBeGreaterThanOrEqual(x0 - 0.005);
      expect(bounds.x1, label).toBeLessThanOrEqual(x1 + 0.005);
      expect(bounds.top, label).toBeGreaterThan(0.15);
    }
  });

  it('centres every produced figure on the screen (TEST_PLAN E-LAY-02)', () => {
    for (const state of produced) {
      const meta = BACKGROUNDS[backgroundFor(state.location, state.lighting)];
      const box = placeCharacter(meta, state.pose);
      // The board is centred on the stage: within 0.5 % of its width is at most 3 px on any phone.
      expect(Math.abs(box.left - 50), `${state.location}/${state.pose}`).toBeLessThan(0.5);
    }
  });

  it('stands on the floor line', () => {
    for (const id of [
      'street-morning',
      'office',
      'cafe',
      'night-food-street',
      'bedroom-morning',
    ] as const) {
      const meta = BACKGROUNDS[id];
      const box = placeCharacter(meta, 'stand');
      const bounds = figureBounds(box, 'stand');
      expect(bounds.contact).toBeCloseTo(meta.floor.y, 6);
      // The ground contact (x 200, the middle of the sprite) is the slot's centre.
      expect(box.left / 100).toBeCloseTo(meta.floor.x, 6);
    }
  });

  it('sits and lies on the mattress front edge, lying from the headboard to inside the footboard', () => {
    for (const id of ['bedroom-dark', 'bedroom-night-lamp', 'bedroom-morning'] as const) {
      const bed = BACKGROUNDS[id].bed;
      if (!bed) throw new Error(`${id} has no bed`);
      const sit = figureBounds(placeCharacter(BACKGROUNDS[id], 'sit-laptop'), 'sit-laptop');
      expect(sit.contact).toBeCloseTo(bed.edge, 6);
      expect(sit.x0).toBeGreaterThan(bed.x0);
      expect(sit.x1).toBeLessThan(bed.x1);
      const lie = figureBounds(placeCharacter(BACKGROUNDS[id], 'lie-sleep'), 'lie-sleep');
      expect(lie.contact).toBeCloseTo(bed.edge, 6);
      expect(lie.x0).toBeCloseTo(bed.lie.left, 6);
      expect(lie.x1).toBeLessThanOrEqual(bed.x1);
      // The lying figure stays above the front edge of the mattress band.
      expect(lie.top).toBeGreaterThan(bed.back - 0.2);
    }
  });

  it('cooks with the pot base on the counter edge, hidden below it by the counter layer', () => {
    const kitchen = BACKGROUNDS.kitchen;
    if (!kitchen.counter) throw new Error('kitchen has no counter');
    const box = placeCharacter(kitchen, 'cook');
    const bounds = figureBounds(box, 'cook');
    expect(bounds.contact).toBeCloseTo(kitchen.counter.y, 6);
    // Any pose in the kitchen keeps the same depth behind the counter.
    for (const pose of POSE_IDS) {
      const other = figureBounds(placeCharacter(kitchen, pose), 'cook');
      expect(other.contact).toBeCloseTo(kitchen.counter.y, 6);
    }
  });

  it('computes the slot width from the 2:3 sprite and board', () => {
    expect(slotWidthOf(0.5)).toBeCloseTo(0.5, 9);
    expect(POSE_ANCHORS.stand.contactY).toBe(CHARACTER_VIEWBOX.groundY);
  });
});

describe('wall clock', () => {
  it('turns the hands continuously, 12 o’clock up and clockwise', () => {
    expect(clockAngles(new Date(2026, 11, 4, 0, 0, 0))).toEqual({ hour: 0, minute: 0, second: 0 });
    expect(clockAngles(new Date(2026, 11, 4, 3, 0, 0))).toEqual({ hour: 90, minute: 0, second: 0 });
    expect(clockAngles(new Date(2026, 11, 4, 15, 30, 0))).toEqual({
      hour: 105,
      minute: 180,
      second: 0,
    });
    const t = clockAngles(new Date(2026, 11, 4, 21, 45, 30));
    expect(t.hour).toBeCloseTo(9 * 30 + 45.5 * 0.5, 6);
    expect(t.minute).toBeCloseTo(45.5 * 6, 6);
    expect(t.second).toBe(180);
    expect(clockAngles(new Date(2026, 11, 4, 23, 59, 59)).hour).toBeLessThan(360);
  });

  it('formats the time as HH:MM for the hidden clock text and with the local date for its datetime', () => {
    expect(clockText(new Date(2026, 11, 4, 7, 5))).toBe('07:05');
    expect(clockText(new Date(2026, 11, 4, 23, 59, 59))).toBe('23:59');
    expect(clockDateTime(new Date(2026, 11, 4, 7, 5))).toBe('2026-12-04T07:05');
    expect(clockDateTime(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31T23:59');
    expect(clockDateTime(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01T00:00');
  });
});

describe('time-of-day tints', () => {
  it('interpolates between keys and holds the ends', () => {
    const keys = [
      [60, 0],
      [120, 1],
    ] as const;
    expect(tintOpacity(keys, 0)).toBe(0);
    expect(tintOpacity(keys, 90)).toBeCloseTo(0.5, 9);
    expect(tintOpacity(keys, 500)).toBe(1);
  });

  it('brings dawn to the dark bedroom before 08:00 and dims the lamp as the night gets later', () => {
    const dawn = TINTS['bedroom-dark']?.[0];
    const late = TINTS['bedroom-night-lamp']?.[0];
    if (!dawn || !late) throw new Error('missing tint');
    expect(tintOpacity(dawn.keys, 2 * 60)).toBe(0);
    expect(tintOpacity(dawn.keys, 7 * 60 + 50)).toBeGreaterThan(0.6);
    expect(tintOpacity(late.keys, 21 * 60)).toBe(0);
    expect(tintOpacity(late.keys, 23 * 60)).toBeGreaterThan(tintOpacity(late.keys, 22 * 60));
    expect(tintOpacity(late.keys, 10)).toBeGreaterThan(0.25);
  });
});

describe('ambient overlays', () => {
  it('sends a cyclist down the street from its vanishing point to the ground point, in view', () => {
    const spec = BACKGROUNDS['street-morning'].fx.find((fx) => fx.kind === 'cyclist');
    const [near, vanish] = spec?.points ?? [];
    if (!spec || !near || !vanish) throw new Error('the street has no cyclist');
    const { x = 0, y = 0, w = 0, h = 0 } = spec;
    const rider = buildAmbient([spec], 'street-morning').querySelector<HTMLElement>(
      '.sr-fx-cyclist',
    );
    if (!rider) throw new Error('no cyclist built');
    // The rider's point (lane %) is the ground point; its offset at scale 0 is the vanishing point.
    expect(x + (parseFloat(rider.style.left) / 100) * w).toBeCloseTo(near.x, 3);
    expect(y + (parseFloat(rider.style.top) / 100) * h).toBeCloseTo(near.y, 3);
    const dx = parseFloat(rider.style.getPropertyValue('--sr-fx-dx'));
    const dy = parseFloat(rider.style.getPropertyValue('--sr-fx-dy'));
    expect(near.x + (dx / 100) * w).toBeCloseTo(vanish.x, 3);
    expect(near.y + (dy / 100) * h).toBeCloseTo(vanish.y, 3);
    expect(rider.querySelector('img')?.getAttribute('src')).toBe(imageUrl('cyclist.webp'));
    // She rides out of the alley's haze and past the character on the visible part of the pavement.
    expect(vanish.y).toBeLessThan(near.y);
    expect(near.x).toBeGreaterThan(SCENES.safeArea.x0 - 0.05);
    expect(vanish.x).toBeLessThan(BACKGROUNDS['street-morning'].floor.x);
  });

  it('casts swaying leaf shadows only where the painting is lit, soft-edged without a filter', () => {
    const spec = BACKGROUNDS.cafe.fx.find((fx) => fx.kind === 'leaves');
    if (!spec?.file || !spec.shade) throw new Error('the café has no leaf shadows');
    // The same painting can be on screen twice while it cross-fades into itself after a time jump.
    const layers = [buildAmbient([spec], 'cafe'), buildAmbient([spec], 'cafe')];
    const light = layers[0]?.querySelector<HTMLElement>('.sr-fx-light');
    if (!light) throw new Error('no leaf layer built');
    expect(light.style.getPropertyValue('mask-image')).toBe(`url("${imageUrl(spec.file)}")`);
    // The board-sized light map is placed from the board's origin, whatever the group's own box.
    const at = (v: number | undefined): number => Number((-(v ?? 0) * 100).toFixed(3));
    expect(light.style.getPropertyValue('mask-position')).toBe(`${at(spec.x)}cqw ${at(spec.y)}cqh`);
    expect(light.style.color).not.toBe('');
    const canopies = light.querySelectorAll('.sr-fx-canopy');
    expect(canopies).toHaveLength(2);
    for (const canopy of canopies) {
      expect(canopy.querySelectorAll('ellipse').length).toBeGreaterThan(10);
      const id = canopy.querySelector('radialGradient')?.id;
      expect(canopy.querySelector('g[fill]')?.getAttribute('fill')).toBe(`url(#${id})`);
    }
    // Soft edges come from the paint: a filter would be re-applied on every frame of the sway.
    expect(layers[0]?.querySelector('filter, [filter]')).toBeNull();
    const ids = layers.flatMap((layer) =>
      [...layer.querySelectorAll('radialGradient')].map((gradient) => gradient.id),
    );
    expect(new Set(ids).size).toBe(4);
    // Without its light map the layer is left out rather than shading the whole painting.
    const unmapped = buildAmbient([{ ...spec, file: 'missing.webp' }], 'cafe');
    expect(unmapped.querySelector('.sr-fx-light')).toBeNull();
  });

  it('rejects a leaf layer without its light map or with a malformed shade colour', () => {
    const base = { kind: 'leaves', x: 0, y: 0, w: 1, h: 1 };
    expect(fxProblems(base)).toContain('leaves: "file" missing');
    expect(fxProblems({ ...base, file: 'cafe-light.webp', shade: '#968876' })).toContain(
      'leaves: "shade" must be "r g b"',
    );
    expect(fxProblems({ ...base, file: 'cafe-light.webp', shade: '150 136 118' })).toEqual([]);
  });
});

describe('scene view', () => {
  it('shows a background only once its image is ready, and cross-fades to the next one', async () => {
    const { root, view, settle, layers } = mountView();
    view.show(stateOf('lunch', 'office', 'day', 'stand'));
    expect(root.dataset.background).toBe('office');
    expect(layers()).toEqual([{ id: 'office', shown: false }]);
    await settle('office');
    expect(layers()).toEqual([{ id: 'office', shown: true }]);

    view.show(stateOf('evening', 'night-food-street', 'night', 'stand'));
    expect(layers()).toEqual([
      { id: 'office', shown: true },
      { id: 'night-food-street', shown: false },
    ]);
    await settle('night-food-street');
    expect(layers()).toEqual([
      { id: 'office', shown: true },
      { id: 'night-food-street', shown: true },
    ]);
    view.destroy();
  });

  it('drops the old layer after the fade (at most 800 ms)', async () => {
    vi.useFakeTimers();
    try {
      const { view, settle, layers } = mountView();
      view.show(stateOf('lunch', 'cafe', 'day', 'stand'));
      await settle('cafe');
      view.show(stateOf('afternoon', 'office', 'day', 'stand'));
      await settle('office');
      expect(FADE_MS).toBeLessThanOrEqual(800);
      vi.advanceTimersByTime(FADE_MS + 150);
      expect(layers()).toEqual([{ id: 'office', shown: true }]);
      view.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('switches the bedroom painting with the lighting and keeps one layer per change', async () => {
    const { root, view, settle, layers } = mountView({ at: new Date(2026, 11, 4, 2, 0) });
    view.show(stateOf('sleep', 'bedroom', 'dark', 'lie-sleep'));
    await settle('bedroom-dark');
    view.show(stateOf('wake-up', 'bedroom', 'morning', 'sleepy'));
    // A newer request replaces one still loading.
    view.show(stateOf('night-chill', 'bedroom', 'night-lamp', 'sit-laptop'));
    expect(layers().map((l) => l.id)).toEqual(['bedroom-dark', 'bedroom-night-lamp']);
    await settle('bedroom-night-lamp');
    expect(root.dataset.lighting).toBe('night-lamp');
    expect(root.dataset.pose).toBe('sit-laptop');
    // Going back to the painting already on screen needs no new layer.
    view.show(stateOf('night-chill', 'bedroom', 'night-lamp', 'sit-laptop'));
    expect(layers().filter((l) => l.id === 'bedroom-night-lamp')).toHaveLength(1);
    view.destroy();
  });

  it('places the character slot for the pose and lighting', async () => {
    const { view, settle } = mountView();
    view.show(stateOf('lunch', 'kitchen', 'day', 'cook'));
    await settle('kitchen');
    const slot = view.characterSlot;
    const box = placeCharacter(BACKGROUNDS.kitchen, 'cook');
    expect(parseFloat(slot.style.left)).toBeCloseTo(box.left, 2);
    expect(parseFloat(slot.style.bottom)).toBeCloseTo(box.bottom, 2);
    expect(parseFloat(slot.style.height)).toBeCloseTo(box.height, 2);
    expect(slot.dataset.pose).toBe('cook');
    expect(slot.dataset.lighting).toBe('day');
    // The counter is drawn in front of the character and lets taps through (pointer-events in CSS).
    const front = slot.parentElement?.querySelector('.sr-scene__front');
    expect(front).not.toBeNull();
    expect(
      slot.compareDocumentPosition(front as Node) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    view.destroy();
  });

  it('turns the clock hands with the injected clock and on time jumps, mirrored in a hidden time', async () => {
    const { host, view, clock, settle } = mountView({ at: new Date(2026, 11, 4, 9, 30, 0) });
    view.show(stateOf('morning', 'street-morning', 'morning', 'stand'));
    await settle('street-morning');
    const hands = () =>
      [...host.querySelectorAll('.sr-scene__back.is-shown .sr-clock > g:not(:first-child)')].map(
        (g) => g.getAttribute('transform'),
      );
    const time = host.querySelector<HTMLTimeElement>(`[data-testid="${SCENE_CLOCK_TEST_ID}"]`);
    expect(host.querySelectorAll(`[data-testid="${SCENE_CLOCK_TEST_ID}"]`)).toHaveLength(1);
    expect(time?.dateTime).toBe('2026-12-04T09:30');
    expect(time?.textContent).toBe('09:30');
    expect(hands()).toContain('rotate(285.00)');
    // The painted clock is decorative; the time element carries the text.
    expect(host.querySelector('.sr-clock')?.getAttribute('aria-hidden')).toBe('true');
    clock.set(new Date(2026, 11, 4, 22, 15, 0));
    clock.jump();
    expect(time?.dateTime).toBe('2026-12-04T22:15');
    expect(time?.textContent).toBe('22:15');
    expect(hands()).toContain('rotate(307.50)');
    // A jump of a whole day keeps the hands and the text but not the date.
    clock.set(new Date(2026, 11, 5, 22, 15, 0));
    clock.jump();
    expect(time?.dateTime).toBe('2026-12-05T22:15');
    expect(time?.textContent).toBe('22:15');
    view.destroy();
  });

  it('lays the hidden time over the painted clock face of the current painting', async () => {
    const { host, view, settle } = mountView();
    const time = host.querySelector<HTMLElement>(`[data-testid="${SCENE_CLOCK_TEST_ID}"]`);
    if (!time) throw new Error('no hidden time');
    // One element for the view, on the board (not in a fading layer), so a cross-fade never doubles it.
    expect(time.parentElement?.classList.contains('sr-scene__board')).toBe(true);
    for (const [state, id] of [
      [stateOf('lunch', 'office', 'day', 'stand'), 'office'],
      [stateOf('evening', 'night-food-street', 'night', 'stand'), 'night-food-street'],
    ] as const) {
      view.show(state);
      await settle(id);
      const face = BACKGROUNDS[id].clock;
      expect(parseFloat(time.style.left), id).toBeCloseTo(face.x * 100, 2);
      expect(parseFloat(time.style.top), id).toBeCloseTo(face.y * 100, 2);
      expect(parseFloat(time.style.width), id).toBeCloseTo(face.r * 200, 2);
    }
    expect(host.querySelectorAll(`[data-testid="${SCENE_CLOCK_TEST_ID}"]`)).toHaveLength(1);
    view.destroy();
  });

  it('hides the second hand with reduced motion', async () => {
    const { host, view, settle } = mountView({ reducedMotion: true });
    view.show(stateOf('lunch', 'office', 'day', 'stand'));
    await settle('office');
    expect(host.querySelector('.sr-clock__second')).toBeNull();
    expect(host.querySelector('.sr-scene')?.classList.contains('is-reduced-motion')).toBe(true);
    view.destroy();
  });

  it('stops its timer while paused and removes everything on destroy', async () => {
    vi.useFakeTimers();
    try {
      const { host, root, view, clock, settle } = mountView({
        at: new Date(2026, 11, 4, 9, 30, 0),
      });
      view.show(stateOf('morning', 'street-morning', 'morning', 'stand'));
      await settle('street-morning');
      const time = host.querySelector<HTMLTimeElement>(`[data-testid="${SCENE_CLOCK_TEST_ID}"]`);
      view.setPaused(true);
      expect(root.classList.contains('is-paused')).toBe(true);
      clock.set(new Date(2026, 11, 4, 10, 45, 0));
      vi.advanceTimersByTime(5000);
      expect(time?.dateTime).toBe('2026-12-04T09:30');
      view.setPaused(false);
      expect(time?.dateTime).toBe('2026-12-04T10:45');
      view.destroy();
      expect(host.querySelector('.sr-scene')).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('knows which backgrounds can follow each scene', () => {
    const at = (h: number, m = 0) => new Date(2026, 11, 4, h, m);
    expect(
      nextBackgrounds(stateOf('sleep', 'bedroom', 'dark', 'lie-sleep', at(0, 20), at(8))),
    ).toEqual(['bedroom-morning']);
    expect(nextBackgrounds(stateOf('morning', 'street-morning', 'morning', 'stand'))).toEqual([
      'office',
      'cafe',
      'kitchen',
    ]);
    expect(nextBackgrounds(stateOf('lunch', 'office', 'day', 'stand'))).toEqual([]);
    expect(nextBackgrounds(stateOf('lunch', 'kitchen', 'day', 'cook'))).toEqual(['office', 'cafe']);
    expect(nextBackgrounds(stateOf('night-chill', 'bedroom', 'night-lamp', 'sit-laptop'))).toEqual([
      'bedroom-dark',
    ]);
  });
});

describe('UI language', () => {
  afterEach(() => {
    setLocale('en');
  });

  /** Alt text of every painting in the DOM, by background. */
  const alts = (host: HTMLElement): Record<string, string | null> =>
    Object.fromEntries(
      [...host.querySelectorAll<HTMLElement>('.sr-scene__back')].map(
        (layer): [string, string | null] => [
          layer.dataset.background ?? '',
          layer.querySelector('.sr-scene__img')?.getAttribute('alt') ?? null,
        ],
      ),
    );

  it('describes each painting in the active language and renames all on screen at a change', async () => {
    vi.useFakeTimers();
    try {
      const { en, vi: vn } = t.catalogs;
      const { host, view, settle, clock } = mountView({ at: new Date(2026, 11, 4, 22, 15) });
      view.show(stateOf('evening', 'night-food-street', 'night', 'stand'));
      await settle('night-food-street');
      expect(alts(host)).toEqual({ 'night-food-street': en['night-food-street'] });
      // The next painting is still loading: both follow the change.
      view.show(stateOf('night-chill', 'bedroom', 'night-lamp', 'sit-laptop'));
      setLocale('vi');
      expect(alts(host)).toEqual({
        'night-food-street': vn['night-food-street'],
        'bedroom-night-lamp': vn['bedroom-night-lamp'],
      });
      // Revealed: the old painting is fading out and follows too.
      await settle('bedroom-night-lamp');
      setLocale('en');
      expect(alts(host)).toEqual({
        'night-food-street': en['night-food-street'],
        'bedroom-night-lamp': en['bedroom-night-lamp'],
      });
      // Dropped after the fade: no longer held, so no longer renamed.
      const dropped = host.querySelector<HTMLImageElement>(
        '[data-background="night-food-street"] .sr-scene__img',
      );
      vi.advanceTimersByTime(FADE_MS + 150);
      expect(Object.keys(alts(host))).toEqual(['bedroom-night-lamp']);
      setLocale('vi');
      expect(dropped?.alt).toBe(en['night-food-street']);
      expect(alts(host)).toEqual({ 'bedroom-night-lamp': vn['bedroom-night-lamp'] });
      // A painting built while Vietnamese is active is described in Vietnamese from the start.
      view.show(stateOf('sleep', 'bedroom', 'dark', 'lie-sleep'));
      expect(alts(host)['bedroom-dark']).toBe(vn['bedroom-dark']);
      // The hidden clock keeps its digits in every language.
      clock.set(new Date(2026, 11, 4, 22, 16));
      clock.jump();
      const time = host.querySelector<HTMLTimeElement>(`[data-testid="${SCENE_CLOCK_TEST_ID}"]`);
      expect(time?.textContent).toBe('22:16');
      expect(time?.dateTime).toBe('2026-12-04T22:16');
      view.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops following the language once destroyed', async () => {
    const { host, view, settle } = mountView();
    view.show(stateOf('lunch', 'cafe', 'day', 'stand'));
    await settle('cafe');
    const painting = host.querySelector<HTMLImageElement>('.sr-scene__img');
    view.destroy();
    setLocale('vi');
    expect(painting?.alt).toBe(t.catalogs.en.cafe);
  });
});

describe('cold start (AC9.2)', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 4, h, m);

  it('shows the first painting at once, its overlays at the next idle moment', async () => {
    vi.useFakeTimers();
    try {
      const { host, view, settle } = mountView({ at: at(9, 30) });
      view.show(stateOf('morning', 'street-morning', 'morning', 'stand'));
      const street = host.querySelector('.sr-scene__back[data-background="street-morning"]');
      if (!street) throw new Error('no street layer');
      const seen: string[] = [];
      const watch = new MutationObserver((list) => {
        for (const record of list) seen.push(record.oldValue ?? '');
      });
      watch.observe(street, { attributeFilter: ['class'], attributeOldValue: true });
      await settle('street-morning');
      seen.push(...watch.takeRecords().map((record) => record.oldValue ?? ''), street.className);
      watch.disconnect();
      // It became visible with its fade switched off, and the fade is back for its later exit.
      expect(seen.some((c) => c.includes('is-instant') && c.includes('is-shown'))).toBe(true);
      expect(street.classList.contains('is-instant')).toBe(false);
      // The first frame needs only the painting: no overlays, light maps or cyclist yet.
      expect(street.querySelector('.sr-fx')).toBeNull();
      vi.advanceTimersByTime(IDLE_FALLBACK_MS);
      expect(street.querySelector('.sr-fx .sr-fx-light')).not.toBeNull();

      // A later scene is built complete, so it fades in with its overlays.
      view.show(stateOf('lunch', 'office', 'day', 'stand'));
      const office = host.querySelector('.sr-scene__back[data-background="office"]');
      expect(office?.querySelector('.sr-fx')).not.toBeNull();
      await settle('office');
      expect(office?.className).not.toContain('is-instant');
      view.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('reveals the kitchen only once its counter is ready too', async () => {
    const { host, view, pending } = mountView();
    view.show(stateOf('lunch', 'kitchen', 'day', 'cook'));
    const waits = pending.get('kitchen') ?? [];
    expect(waits).toHaveLength(2);
    waits[0]?.();
    await flush();
    expect(host.querySelector('.is-shown')).toBeNull();
    waits[1]?.();
    await flush();
    expect(host.querySelector('.sr-scene__back')?.classList.contains('is-shown')).toBe(true);
    expect(host.querySelector('.sr-scene__front')?.classList.contains('is-shown')).toBe(true);
    view.destroy();
  });

  it('prefetches the next places one at a time, after the first frame, near the end of a scene', async () => {
    vi.useFakeTimers();
    try {
      const { view, settle, prefetches } = mountView({ at: at(10, 58) });
      const asked = () => prefetches.map((p) => [p.url, p.decode]);
      view.show(stateOf('morning', 'street-morning', 'morning', 'stand', at(8, 30), at(11)));
      vi.advanceTimersByTime(5000);
      expect(prefetches, 'nothing before the first frame').toEqual([]);
      await settle('street-morning');
      vi.advanceTimersByTime(IDLE_FALLBACK_MS);
      expect(asked()).toEqual([[imageUrl('office.webp'), false]]);
      vi.advanceTimersByTime(5000);
      expect(prefetches, 'one at a time').toHaveLength(1);
      for (const index of [0, 1]) {
        prefetches[index]?.done();
        await flush();
        vi.advanceTimersByTime(IDLE_FALLBACK_MS);
      }
      // Three possible lunch places: fetched, never decoded.
      expect(asked()).toEqual([
        [imageUrl('office.webp'), false],
        [imageUrl('cafe.webp'), false],
        [imageUrl('kitchen.webp'), false],
      ]);
      prefetches[2]?.done();
      await flush();
      vi.advanceTimersByTime(5000);
      expect(prefetches, 'each place once').toHaveLength(3);
      view.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('prefetches nothing long before a scene ends, then decodes its certain successor', async () => {
    vi.useFakeTimers();
    try {
      const { view, settle, clock, prefetches } = mountView({ at: at(22) });
      view.show(stateOf('night-chill', 'bedroom', 'night-lamp', 'sit-laptop', at(21), at(23, 59)));
      await settle('bedroom-night-lamp');
      vi.advanceTimersByTime(10_000);
      expect(prefetches).toEqual([]);
      clock.set(at(23, 57));
      vi.advanceTimersByTime(1000 + IDLE_FALLBACK_MS);
      expect(prefetches.map((p) => [p.url, p.decode])).toEqual([
        [imageUrl('bedroom-dark.webp'), true],
      ]);
      view.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});

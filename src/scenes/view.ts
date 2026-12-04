/**
 * Scene view (session 03, T30–T33; ARCHITECTURE §5, §5.1). The background "board" (2:3, the painted
 * image) covers the stage and stays centred, so its content keeps its place on every phone shape; the
 * character slot, the live wall clock and the ambient overlays are positioned in board fractions.
 * A new background fades in only once its image is decoded, over at most `FADE_MS`.
 *
 * Cold start (PROJECT AC9.2): the first frame needs only the current painting (and the kitchen counter).
 * It appears without a fade as soon as it is decoded; its ambient overlays (with their light maps and
 * the cyclist) follow at the next idle moment, and the paintings of the next scenes are fetched only
 * after that frame, one at a time when the browser is idle, in the last minutes of a scene.
 *
 * Each painting's alt text is in the UI language: read when its layer is built, and renamed on every
 * painting still on screen when the language changes. The hidden clock text stays HH:MM.
 */
import type { Clock, SceneState, SceneView } from '../contracts';
import { followLocale } from '../i18n';
import { buildAmbient } from './ambient';
import {
  BACKGROUNDS,
  NATIVE_LIGHTING,
  backgroundFor,
  imageUrl,
  type BackgroundId,
} from './backgrounds';
import { placeCharacter } from './placement';
import { t } from './strings';
import { TINTS, minuteOf, tintOpacity, type TintSpec } from './tints';
import { clockDateTime, clockText, createWallClock, type WallClock } from './wall-clock';

/**
 * `data-testid` of the visually hidden `<time datetime="YYYY-MM-DDTHH:MM">HH:MM</time>` (local time)
 * that mirrors the wall clock and lies over the painted clock face.
 */
export const SCENE_CLOCK_TEST_ID = 'scene-clock';
/** Cross-fade between two backgrounds (PROJECT AC6.2: at most 800 ms). */
export const FADE_MS = 700;
export const REDUCED_FADE_MS = 250;
/** A background is shown at the latest this long after it was requested, even if still loading. */
export const LOAD_TIMEOUT_MS = 3000;
/** How long before a scene ends its known successor background starts loading. */
export const PRELOAD_LEAD_MS = 3 * 60_000;
/** Longest wait for an idle moment before the overlays of the first scene are added anyway. */
export const AMBIENT_IDLE_MS = 300;
/** Longest wait for an idle moment before the next prefetch starts anyway. */
export const PREFETCH_IDLE_MS = 2000;
/** Without idle callbacks (Safari, jsdom), deferred work runs this long after it was scheduled. */
export const IDLE_FALLBACK_MS = 50;
const TICK_MS = 1000;
/** Prefetched images kept referenced (most recent), so their decoded bitmaps are not dropped at once. */
const KEEP_PREFETCHED = 3;

/** Backgrounds that can follow `state` at its end (several when the next place is a daily choice). */
export function nextBackgrounds(state: SceneState): BackgroundId[] {
  switch (state.scene) {
    case 'sleep':
      return ['bedroom-morning'];
    case 'wake-up':
      return ['street-morning'];
    case 'morning':
      return ['office', 'cafe', 'kitchen'];
    case 'lunch':
      // The afternoon keeps an office or café lunch's place; after a kitchen lunch it is one of the two.
      return state.location === 'kitchen' ? ['office', 'cafe'] : [];
    case 'afternoon':
      return ['night-food-street'];
    case 'evening':
      return ['bedroom-night-lamp'];
    case 'night-chill':
      return ['bedroom-dark'];
  }
}

export interface SceneViewDeps {
  /** Resolves once `img` can be painted without a flash (decoded), failed, or took too long. */
  ready(img: HTMLImageElement): Promise<void>;
  /**
   * Fetches `url` into the cache ahead of its scene, decoded too when `decode`; resolves when done,
   * failed or too slow, with the image to keep referenced (or `null`).
   */
  prefetch(url: string, decode: boolean): Promise<HTMLImageElement | null>;
}

/** Default `ready`: `decode()` (or load/error events), with `LOAD_TIMEOUT_MS` as the upper bound. */
export function imageReady(img: HTMLImageElement): Promise<void> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, LOAD_TIMEOUT_MS);
    const finish = (): void => {
      window.clearTimeout(timer);
      resolve();
    };
    if (typeof img.decode === 'function') {
      img.decode().then(finish, finish);
    } else if (img.complete) {
      finish();
    } else {
      img.addEventListener('load', finish, { once: true });
      img.addEventListener('error', finish, { once: true });
    }
  });
}

/** Default `prefetch`: an off-screen image; `LOAD_TIMEOUT_MS` bounds it so one slow file never stalls the queue. */
export function prefetchImage(url: string, decode: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    const timer = window.setTimeout(() => resolve(null), LOAD_TIMEOUT_MS);
    const finish = (): void => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.addEventListener(
      'load',
      () => {
        if (decode && typeof img.decode === 'function') img.decode().then(finish, finish);
        else finish();
      },
      { once: true },
    );
    img.addEventListener('error', finish, { once: true });
    img.src = url;
  });
}

function div(className: string): HTMLDivElement {
  const node = document.createElement('div');
  node.className = className;
  return node;
}

function picture(className: string, file: string, alt: string): HTMLImageElement {
  const img = document.createElement('img');
  img.className = className;
  img.alt = alt;
  img.decoding = 'async';
  img.draggable = false;
  // Scene images are what the scene waits for: fetch them before anything else (set before `src`).
  img.setAttribute('fetchpriority', 'high');
  const url = imageUrl(file);
  if (url) img.src = url;
  return img;
}

interface Layer {
  readonly id: BackgroundId;
  /** Painting, wall clock, ambient overlays and tints: behind the character. */
  readonly back: HTMLElement;
  /** Furniture in front of the character (kitchen counter), if any. */
  readonly front: HTMLElement | null;
  /** The painting, described by its alt text (the counter is decorative). */
  readonly painting: HTMLImageElement;
  /** The painting and the counter: the layer is revealed once all of them are ready. */
  readonly images: readonly HTMLImageElement[];
  readonly clock: WallClock;
  readonly tints: readonly { node: HTMLElement; spec: TintSpec }[];
  /** Adds the ambient overlays when the layer was built without them (cold start), else `null`. */
  readonly addAmbient: (() => void) | null;
}

export function createSceneViewWith(
  host: HTMLElement,
  opts: { clock: Clock; reducedMotion: boolean },
  deps: SceneViewDeps,
): SceneView {
  const fadeMs = opts.reducedMotion ? REDUCED_FADE_MS : FADE_MS;
  const root = div('sr-scene');
  root.classList.toggle('is-reduced-motion', opts.reducedMotion);
  root.style.setProperty('--sr-scene-fade', `${fadeMs}ms`);
  const board = div('sr-scene__board');
  const relight = div('sr-scene__relight');
  const characterSlot = div('sr-scene__character');
  // The painted clock's time for assistive technology and the e2e tests: it covers the clock face of
  // the current painting (placed by `show`) but is clipped, so it is never painted.
  const time = document.createElement('time');
  time.className = 'sr-scene__time';
  time.dataset.testid = SCENE_CLOCK_TEST_ID;
  board.append(relight, characterSlot, time);
  root.append(board);
  host.append(root);

  let scene: SceneState | null = null;
  /** Fully shown layer, and the one waiting for its image before it fades in. */
  let shown: Layer | null = null;
  let entering: Layer | null = null;
  let timer: number | undefined;
  let destroyed = false;
  const timeouts = new Set<number>();
  /** Cancel functions of the pending idle tasks. */
  const idleTasks = new Set<() => void>();
  /** Next backgrounds waiting to be prefetched, and the URLs already handled for this scene. */
  const queue: { url: string; decode: boolean }[] = [];
  const requested = new Set<string>();
  const preloaded = new Map<string, HTMLImageElement>();
  let prefetching = false;
  /** Nothing is prefetched before the first background is on screen. */
  let firstFrame = false;
  /** Layers in the DOM: shown, entering and one still fading out. */
  const mounted = new Set<Layer>();
  const stopFollowingLocale = followLocale(() => {
    for (const layer of mounted) layer.painting.alt = t(layer.id);
  });

  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timeouts.delete(id);
      fn();
    }, ms);
    timeouts.add(id);
  };

  /** Runs `fn` at the next idle moment, at the latest after `timeoutMs`; cancelled by `destroy`. */
  const whenIdle = (fn: () => void, timeoutMs: number): void => {
    let cancel = (): void => undefined;
    const run = (): void => {
      idleTasks.delete(cancel);
      if (!destroyed) fn();
    };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: timeoutMs });
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(run, IDLE_FALLBACK_MS);
      cancel = () => window.clearTimeout(id);
    }
    idleTasks.add(cancel);
  };

  /** `coldStart`: nothing is on screen yet, so the overlays wait until the painting is (`addAmbient`). */
  const buildLayer = (id: BackgroundId, coldStart: boolean): Layer => {
    const meta = BACKGROUNDS[id];
    const back = div('sr-scene__layer sr-scene__back');
    back.dataset.background = id;
    const painting = picture('sr-scene__img', meta.file, t(id));
    // Fills the strip above the board (behind the status bar) with the top rows of the painting.
    const cap = div('sr-scene__cap');
    const url = imageUrl(meta.file);
    if (url) cap.style.backgroundImage = `url("${url}")`;
    const clock = createWallClock(meta.clock, { seconds: !opts.reducedMotion });
    const tints = (TINTS[id] ?? []).map((spec) => {
      const node = div(`sr-tint sr-tint--${spec.name}`);
      node.setAttribute('aria-hidden', 'true');
      node.style.setProperty('--sr-light-x', `${meta.light.x * 100}%`);
      node.style.setProperty('--sr-light-y', `${meta.light.y * 100}%`);
      return { node, spec };
    });
    back.append(cap, painting, clock.element, ...tints.map((tint) => tint.node));
    // Between the clock and the tints, so the time-of-day light also falls on the overlays.
    const addAmbient = (): void => {
      clock.element.after(buildAmbient(meta.fx, id));
    };
    if (!coldStart) addAmbient();
    const images = [painting];
    let front: HTMLElement | null = null;
    if (meta.counter) {
      front = div('sr-scene__layer sr-scene__front');
      front.dataset.background = id;
      const counter = picture('sr-scene__counter', meta.counter.file, '');
      counter.style.top = `${meta.counter.y * 100}%`;
      counter.style.height = `${(1 - meta.counter.y) * 100}%`;
      front.append(counter);
      images.push(counter);
    }
    return {
      id,
      back,
      front,
      painting,
      images,
      clock,
      tints,
      addAmbient: coldStart ? addAmbient : null,
    };
  };

  const refresh = (layer: Layer, now: Date): void => {
    layer.clock.set(now);
    const minute = minuteOf(now);
    for (const { node, spec } of layer.tints) {
      const opacity = tintOpacity(spec.keys, minute).toFixed(3);
      if (node.style.opacity !== opacity) node.style.opacity = opacity;
    }
  };

  /** Prefetches the queued backgrounds one at a time, each at an idle moment after the first frame. */
  const pump = (): void => {
    if (destroyed || !firstFrame || prefetching || queue.length === 0) return;
    prefetching = true;
    whenIdle(() => {
      const next = queue.shift();
      if (!next) {
        prefetching = false;
        return;
      }
      deps
        .prefetch(next.url, next.decode)
        .then(
          (img) => {
            if (!img) return;
            preloaded.set(next.url, img);
            for (const key of [...preloaded.keys()].slice(0, -KEEP_PREFETCHED)) {
              preloaded.delete(key);
            }
          },
          () => undefined,
        )
        .finally(() => {
          prefetching = false;
          pump();
        });
    }, PREFETCH_IDLE_MS);
  };

  /**
   * Queues the backgrounds that can follow the current scene in its last minutes (`PRELOAD_LEAD_MS`):
   * decoded too only when the next place is certain (a decoded bitmap costs memory), so the three
   * possible lunch places are only fetched.
   */
  const preloadNext = (now: Date): void => {
    if (!scene) return;
    const left = scene.end.getTime() - now.getTime();
    if (left <= 0 || left > PRELOAD_LEAD_MS) return;
    const next = nextBackgrounds(scene);
    for (const id of next) {
      const url = imageUrl(BACKGROUNDS[id].file);
      if (!url || requested.has(url)) continue;
      requested.add(url);
      queue.push({ url, decode: next.length === 1 });
    }
    pump();
  };

  const tick = (): void => {
    const now = opts.clock.now();
    for (const layer of [shown, entering]) if (layer) refresh(layer, now);
    // Compared on the full stamp: a jump of whole days keeps HH:MM but changes the date.
    const stamp = clockDateTime(now);
    if (time.dateTime !== stamp) {
      time.dateTime = stamp;
      time.textContent = clockText(now);
    }
    preloadNext(now);
  };

  const start = (): void => {
    tick();
    timer ??= window.setInterval(tick, TICK_MS);
  };
  const stop = (): void => {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
  };

  const drop = (layer: Layer): void => {
    mounted.delete(layer);
    layer.back.remove();
    layer.front?.remove();
  };

  const reveal = (layer: Layer): void => {
    entering = null;
    const previous = shown;
    shown = layer;
    const parts = layer.front ? [layer.back, layer.front] : [layer.back];
    const flush = (): void => {
      for (const part of parts) void getComputedStyle(part).opacity;
    };
    // Cold start: there is nothing to fade from, so the painting appears the moment it is decoded.
    if (!previous) for (const part of parts) part.classList.add('is-instant');
    // Resolve the starting opacity first so the fade runs even when the image was already decoded.
    flush();
    for (const part of parts) part.classList.add('is-shown');
    if (!previous) {
      // Apply the full opacity before the fade comes back for the layer's later exit.
      flush();
      for (const part of parts) part.classList.remove('is-instant');
    }
    if (previous) {
      previous.front?.classList.remove('is-shown');
      later(() => drop(previous), fadeMs + 100);
    }
    const { addAmbient } = layer;
    if (addAmbient) {
      whenIdle(() => {
        if (shown === layer) addAmbient();
      }, AMBIENT_IDLE_MS);
    }
    if (!firstFrame) {
      firstFrame = true;
      pump();
    }
  };

  const switchTo = (id: BackgroundId): void => {
    if (entering?.id === id || (!entering && shown?.id === id)) return;
    if (entering) {
      drop(entering);
      entering = null;
    }
    // Back to the background that is still on screen: nothing to load.
    if (shown?.id === id) return;
    const layer = buildLayer(id, shown === null);
    entering = layer;
    characterSlot.before(layer.back);
    if (layer.front) board.append(layer.front);
    mounted.add(layer);
    refresh(layer, opts.clock.now());
    Promise.all(layer.images.map((image) => deps.ready(image))).then(
      () => {
        if (entering === layer && !destroyed) reveal(layer);
      },
      () => undefined,
    );
  };

  const unsubscribe = opts.clock.onJump(tick);
  start();

  return {
    characterSlot,
    show(state: SceneState) {
      // A new scene has new successors: forget what was queued for the previous one.
      if (scene?.scene !== state.scene || scene.start.getTime() !== state.start.getTime()) {
        queue.length = 0;
        requested.clear();
      }
      scene = state;
      const id = backgroundFor(state.location, state.lighting);
      root.dataset.scene = state.scene;
      root.dataset.location = state.location;
      root.dataset.lighting = state.lighting;
      root.dataset.pose = state.pose;
      root.dataset.background = id;
      // Lighting that the painting does not have (never produced by the timeline): a CSS tint.
      if (state.lighting === NATIVE_LIGHTING[id]) delete root.dataset.relight;
      else root.dataset.relight = state.lighting;
      const box = placeCharacter(BACKGROUNDS[id], state.pose);
      characterSlot.style.left = `${box.left.toFixed(3)}%`;
      characterSlot.style.bottom = `${box.bottom.toFixed(3)}%`;
      characterSlot.style.height = `${box.height.toFixed(3)}%`;
      characterSlot.dataset.pose = state.pose;
      characterSlot.dataset.lighting = state.lighting;
      // The hidden time takes the box of the painted clock face (radius r of the board width).
      const face = BACKGROUNDS[id].clock;
      time.style.left = `${(face.x * 100).toFixed(3)}%`;
      time.style.top = `${(face.y * 100).toFixed(3)}%`;
      time.style.width = `${(face.r * 200).toFixed(3)}%`;
      switchTo(id);
      tick();
    },
    setPaused(paused) {
      root.classList.toggle('is-paused', paused);
      if (paused) stop();
      else start();
    },
    destroy() {
      destroyed = true;
      stop();
      for (const id of timeouts) window.clearTimeout(id);
      timeouts.clear();
      for (const cancel of idleTasks) cancel();
      idleTasks.clear();
      queue.length = 0;
      preloaded.clear();
      unsubscribe();
      stopFollowingLocale();
      root.remove();
    },
  };
}

/** Mounts the scene view into `host` (ARCHITECTURE §5). */
export function createSceneView(
  host: HTMLElement,
  opts: { clock: Clock; reducedMotion: boolean },
): SceneView {
  return createSceneViewWith(host, opts, { ready: imageReady, prefetch: prefetchImage });
}

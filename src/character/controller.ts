/**
 * The character (PROJECT F3–F5, ARCHITECTURE §5, ADR-017): raster sprites stacked in one SVG with
 * the hit zones of the current sprite, idle loops per pose, reactions, gesture recognition and the
 * test hooks of §5.1 (`data-testid="character"`, `data-zone`, `data-reaction`).
 *
 * Motion: the idle breathing and sway are CSS animations of `scale`/`rotate` on an HTML wrapper around
 * the SVG (the body), reactions are Web Animations of the SVG's `transform` (both composited, origin at
 * the feet); blinks, glances, typing and stirring swap small patches or whole frames; reaction overlays
 * are small SVG shapes. The looping idle overlays (z's, steam) are HTML boxes next to the body, in the
 * rig that holds both: Chrome cannot composite `scale`/`rotate` on an SVG element, an animated SVG child
 * costs a layout on every frame the page draws, and overlays inside the scaled body made every frame
 * of the dark bedroom expensive to draw (QA-016).
 */
import type {
  Appearance,
  CharacterController,
  InteractionEvent,
  OutfitId,
  PoseId,
  ReactionId,
  ZoneId,
} from '../contracts';
import { CHARACTER_VIEWBOX, TEST_IDS, ZONE_IDS } from '../contracts';
import { followLocale } from '../i18n';
import { steam, svgEl, zGlyph } from './fx';
import { createGestureRecognizer, createShakeDetector } from './gestures';
import type { FxCue, ReactionStage } from './reactions';
import { scriptFor } from './reactions';
import { OUTFITS, preloadThumbnail, thumbnailDone } from './outfits';
import type { FullSprite, Sprite } from './sprites';
import {
  assetUrl,
  baseSprite,
  loadImage,
  patchesOf,
  shownOutfit,
  variantOf,
  warmUpList,
} from './sprites';
import { t } from './strings';

const DEFAULT_APPEARANCE: Appearance = {
  skin: '#f6d2b8',
  hairColor: '#2b1f1d',
  hairStyle: 'curtain-bangs',
  eyeColor: '#2b1f1d',
  glasses: true,
};

/** Hit zones in paint order: later zones win where they overlap. */
const ZONE_ORDER: readonly ZoneId[] = ['body', 'feet', 'head', 'face', 'hand-right', 'hand-left'];
const EYE_PATCHES = new Set(['blink', 'look-screen-left', 'look-screen-right']);
/** Longest wait for an idle moment before the next background image loads anyway. */
const IDLE_TIMEOUT_MS = 2000;
/** Performance mark set when the first sprite is on screen (startup measurements, AC9.2). */
export const SHOWN_MARK = 'sr:character-shown';
/** Box of each looping idle overlay in viewBox units, around its anchor at (0, 0). */
const AMBIENT_BOX = {
  z: [-12, -12, 24, 24],
  steam: [-10, -54, 20, 60],
} as const;

const rand = (min: number, max: number): number => min + Math.random() * (max - min);

// Decoded images, shared by every character: a sprite is decoded once before it is shown.
const decodedImages = new Map<string, { image: HTMLImageElement; ready: Promise<void> }>();
const MAX_DECODED = 14;

function decodeImage(url: string, priority: 'high' | 'low'): Promise<void> {
  const known = decodedImages.get(url);
  if (known) {
    decodedImages.delete(url);
    decodedImages.set(url, known);
    return known.ready;
  }
  // High for the sprite on screen, low for background loading.
  const loaded = loadImage(url, priority);
  decodedImages.set(url, loaded);
  for (const key of decodedImages.keys()) {
    if (decodedImages.size <= MAX_DECODED) break;
    decodedImages.delete(key);
  }
  return loaded.ready;
}

type Cancel = () => void;

/** One image of the background warm-up. */
interface WarmUpStep {
  /** Already loaded: skipped without waiting for an idle moment. */
  done: () => boolean;
  load: () => Promise<void>;
}

/** Runs `run` once the next frame has been painted. */
function afterPaint(run: () => void): Cancel {
  let timer: number | undefined;
  const frame = window.requestAnimationFrame(() => {
    timer = window.setTimeout(run, 0);
  });
  return () => {
    window.cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  };
}

/** Runs `run` when the browser is idle (at the latest after IDLE_TIMEOUT_MS). */
function whenIdle(run: () => void): Cancel {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(() => run(), { timeout: IDLE_TIMEOUT_MS });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 50);
  return () => window.clearTimeout(id);
}

interface Layer {
  sprite: Sprite;
  image: SVGImageElement;
  ready: Promise<void>;
  isReady: boolean;
}

interface Running {
  id: ReactionId;
  resolve: () => void;
  timers: Set<number>;
  animations: Set<Animation>;
  nodes: Element[];
}

/** The pose of the character on screen, for the wardrobe note (ADR-018). */
let activeCharacter: { pose(): PoseId } | null = null;

export function activePose(): PoseId | null {
  return activeCharacter?.pose() ?? null;
}

export function createCharacter(
  host: HTMLElement,
  opts: { reducedMotion: boolean; appearance?: Partial<Appearance> },
): CharacterController {
  const look = { ...DEFAULT_APPEARANCE, ...opts.appearance };
  const reduced = opts.reducedMotion;

  const figure = svgEl('g', { class: 'sr-char__figure' });
  const fxLayer = svgEl('g', { class: 'sr-char__fx', 'aria-hidden': 'true' });
  const zoneLayer = svgEl('g', { class: 'sr-char__zones' });
  const zones = new Map<ZoneId, SVGPolygonElement>(
    ZONE_ORDER.map((zone) => [
      zone,
      svgEl('polygon', { class: 'sr-char__zone', 'data-zone': zone, points: '' }),
    ]),
  );
  zoneLayer.append(...zones.values());
  const root = svgEl(
    'svg',
    {
      class: 'sr-char',
      viewBox: `0 0 ${CHARACTER_VIEWBOX.width} ${CHARACTER_VIEWBOX.height}`,
      preserveAspectRatio: 'xMidYMax meet',
      role: 'img',
      'data-testid': TEST_IDS.character,
      'data-motion': reduced ? 'reduced' : 'full',
    },
    [figure, fxLayer, zoneLayer],
  );
  const stopFollowingLocale = followLocale(() => root.setAttribute('aria-label', t('character')));
  root.style.setProperty('--sr-char-skin', look.skin);
  root.style.setProperty('--sr-char-hair', look.hairColor);
  root.style.setProperty('--sr-char-eye', look.eyeColor);
  // Also inline, so no stylesheet order can give touches on him back to the browser (QA-001).
  root.style.touchAction = 'none';
  // The looping idle overlays, in a box that matches the SVG's viewBox (`xMidYMax meet`).
  const ambientBox = document.createElement('div');
  ambientBox.className = 'sr-char-ambient__box';
  const ambient = document.createElement('div');
  ambient.className = 'sr-char-ambient';
  ambient.setAttribute('aria-hidden', 'true');
  ambient.append(ambientBox);
  // The body carries the idle body motion; the rig holds the body and, outside it, the overlays, and
  // mirrors the root's pose, motion and pause state for CSS.
  const body = document.createElement('div');
  body.className = 'sr-char-body';
  body.append(root);
  const rig = document.createElement('div');
  rig.className = 'sr-char-rig';
  rig.dataset.motion = reduced ? 'reduced' : 'full';
  rig.append(body, ambient);
  host.append(rig);

  let destroyed = false;
  let paused = false;
  const timers = new Set<number>();
  const later = (ms: number, run: () => void): number => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!destroyed) run();
    }, ms);
    timers.add(id);
    return id;
  };

  // ---------------------------------------------------------------- sprites
  const layers = new Map<string, Layer>();
  let base: FullSprite | null = null;
  let pending: FullSprite | null = null;
  let showing: string | null = null;
  let shownMarked = false;
  const patchesOn = new Set<string>();

  const render = (): void => {
    for (const [id, layer] of layers) {
      // A patch shows only once decoded; until then its idle effect is simply skipped.
      const on =
        layer.sprite.layer === 'full'
          ? id === showing
          : layer.isReady &&
            base !== null &&
            showing === base.id &&
            patchesOn.has(layer.sprite.variant);
      layer.image.toggleAttribute('data-on', on);
    }
  };

  const layerFor = (sprite: Sprite, priority: 'high' | 'low'): Layer => {
    const known = layers.get(sprite.id);
    if (known) return known;
    const url = assetUrl(sprite.file);
    const image = svgEl('image', {
      class: 'sr-char__layer',
      x: sprite.place.x,
      y: sprite.place.y,
      width: sprite.place.width,
      height: sprite.place.height,
      preserveAspectRatio: 'none',
      'data-sprite': sprite.id,
    });
    let loaded = false;
    const loadedOnce = new Promise<void>((resolve) => {
      const done = (): void => {
        loaded = true;
        resolve();
      };
      image.addEventListener('load', done, { once: true });
      image.addEventListener('error', done, { once: true });
    });
    image.setAttribute('href', url);
    // Full sprites under the patches.
    if (sprite.layer === 'full') {
      const firstPatch = [...layers.values()].find((l) => l.sprite.layer === 'patch');
      figure.insertBefore(image, firstPatch?.image ?? null);
    } else {
      figure.append(image);
    }
    const layer: Layer = { sprite, image, ready: Promise.resolve(), isReady: false };
    // Decoded, then painted by the SVG image (from the memory cache) or a short grace period.
    layer.ready = decodeImage(url, priority)
      .then(() =>
        loaded
          ? undefined
          : Promise.race([
              loadedOnce,
              new Promise<void>((resolve) => window.setTimeout(resolve, 200)),
            ]),
      )
      .then(() => {
        layer.isReady = true;
      });
    layers.set(sprite.id, layer);
    return layer;
  };

  const setPatch = (kind: string, on: boolean): void => {
    if (on && EYE_PATCHES.has(kind)) for (const eye of EYE_PATCHES) patchesOn.delete(eye);
    if (on) patchesOn.add(kind);
    else patchesOn.delete(kind);
    render();
  };

  const showFrame = (name: string | null): boolean => {
    if (!base) return false;
    if (name === null) {
      showing = base.id;
    } else {
      const variant = variantOf(base, name);
      const layer = variant && layers.get(variant.id);
      if (!layer?.isReady) return false;
      showing = layer.sprite.id;
    }
    render();
    return true;
  };

  const drawZones = (sprite: FullSprite): void => {
    for (const [zone, polygon] of zones) {
      polygon.setAttribute('points', sprite.zones[zone].map(([x, y]) => `${x},${y}`).join(' '));
    }
  };

  /**
   * Loads what `sprite` may show besides itself (patches, idle frames, hero reactions), then the
   * wardrobe thumbnails (once per app run), only after its first frame is on screen: one image at a
   * time in idle moments, so a cold start decodes nothing but the sprite on screen (AC9.2). A pose
   * or outfit change stops the queue; the next one starts with the new sprite's images.
   */
  let stopWarmUp: Cancel = () => undefined;
  const startWarmUp = (sprite: FullSprite): void => {
    stopWarmUp();
    const queue: WarmUpStep[] = [
      ...warmUpList(sprite).map((extra) => ({
        done: () => layers.get(extra.id)?.isReady === true,
        load: () => layerFor(extra, 'low').ready,
      })),
      ...OUTFITS.map(({ id }) => ({
        done: () => thumbnailDone(id),
        load: () => preloadThumbnail(id),
      })),
    ];
    let cancelled = false;
    let cancelStep: Cancel;
    const step = (): void => {
      const next = queue.shift();
      if (cancelled || !next) return;
      if (next.done()) {
        step();
        return;
      }
      cancelStep = whenIdle(() => {
        if (cancelled) return;
        void next.load().then(() => {
          if (!cancelled) step();
        });
      });
    };
    cancelStep = afterPaint(step);
    stopWarmUp = () => {
      cancelled = true;
      cancelStep();
    };
  };

  const swapTo = async (next: FullSprite): Promise<void> => {
    pending = next;
    // Nothing else loads while the next sprite is on its way.
    stopWarmUp();
    const layer = layerFor(next, 'high');
    await layer.ready;
    if (destroyed || pending !== next) return;
    pending = null;
    stopIdle();
    base = next;
    showing = next.id;
    patchesOn.clear();
    for (const [id, other] of layers) {
      if (other.sprite.pose !== next.pose || other.sprite.outfit !== next.outfit) {
        other.image.remove();
        layers.delete(id);
      }
    }
    render();
    drawZones(next);
    root.dataset.sprite = next.id;
    if (!shownMarked) {
      shownMarked = true;
      performance.mark(SHOWN_MARK);
    }
    startWarmUp(next);
    startIdle();
  };

  // ---------------------------------------------------------------- idle loops
  let idleStop: (() => void) | null = null;
  let idleMotion: Animation | null = null;
  let reaction: Running | null = null;

  const stopIdleMotion = (): void => {
    idleMotion?.cancel();
    idleMotion = null;
  };

  const runIdle = (sprite: FullSprite): (() => void) => {
    const own = new Set<number>();
    let stopped = false;
    const after = (ms: number, run: () => void): void => {
      const id = later(ms, () => {
        own.delete(id);
        if (!stopped) run();
      });
      own.add(id);
    };
    const nodes: Element[] = [];
    const kinds = patchesOf(sprite);
    const free = (): boolean => reaction === null && !paused;
    let busy = false;

    const addAmbient = (
      kind: keyof typeof AMBIENT_BOX,
      glyph: SVGElement,
      at: readonly [number, number],
      index: number,
    ): void => {
      const [minX, minY, width, height] = AMBIENT_BOX[kind];
      const pct = (units: number, of: number): string => `${((units / of) * 100).toFixed(3)}%`;
      const { width: viewWidth, height: viewHeight } = CHARACTER_VIEWBOX;
      const item = document.createElement('div');
      item.className = `sr-char-ambient__${kind}`;
      item.style.left = pct(at[0] + minX, viewWidth);
      item.style.top = pct(at[1] + minY, viewHeight);
      item.style.width = pct(width, viewWidth);
      item.style.height = pct(height, viewHeight);
      item.style.setProperty('--sr-char-i', String(index));
      item.append(svgEl('svg', { viewBox: `${minX} ${minY} ${width} ${height}` }, [glyph]));
      ambientBox.append(item);
      nodes.push(item);
    };
    /** Undoes an idle visual unless a reaction took over meanwhile (it resets them itself). */
    const settle = (action: () => void): void => {
      if (free()) action();
      busy = false;
    };

    // Blinks (closed-eye patch), a little longer when he is drowsy.
    if (kinds.has('blink') && sprite.pose !== 'lie-sleep') {
      const drowsy = sprite.pose === 'sleepy';
      const blink = (): void => {
        if (free() && !busy) {
          if (showing !== sprite.id) showFrame(null);
          busy = true;
          setPatch('blink', true);
          const close = drowsy ? rand(260, 700) : rand(110, 160);
          after(close, () => {
            settle(() => setPatch('blink', false));
            if (!drowsy && Math.random() < 0.2) {
              after(140, () => {
                if (!free() || busy) return;
                busy = true;
                setPatch('blink', true);
                after(120, () => settle(() => setPatch('blink', false)));
              });
            }
          });
        }
        after(drowsy ? rand(1800, 4200) : rand(2400, 6000), blink);
      };
      after(rand(1200, 2800), blink);
    }

    // Glances to the sides (stand, outfits that have them).
    const glances = ['look-screen-left', 'look-screen-right'].filter((kind) => kinds.has(kind));
    if (glances.length > 0) {
      const glance = (): void => {
        if (free() && !busy) {
          busy = true;
          setPatch(glances[Math.floor(Math.random() * glances.length)] ?? 'blink', true);
          after(rand(900, 1600), () =>
            settle(() => {
              for (const kind of glances) patchesOn.delete(kind);
              render();
            }),
          );
        }
        after(rand(8000, 14000), glance);
      };
      after(rand(5000, 9000), glance);
    }

    // Drowsy morning: a yawn, a stretch or a little doze now and then.
    if (sprite.pose === 'sleepy') {
      const drowse = (): void => {
        if (free() && !busy) {
          const roll = Math.random();
          const variant = roll < 0.45 ? 'yawn' : roll < 0.7 ? 'stretch' : null;
          if (variant && showFrame(variant)) {
            busy = true;
            after(variant === 'yawn' ? 2000 : 1700, () => settle(() => showFrame(null)));
          } else if (kinds.has('blink')) {
            busy = true;
            setPatch('blink', true);
            if (!reduced && typeof root.animate === 'function') {
              idleMotion = root.animate(
                [
                  { transform: 'rotate(0deg)' },
                  { transform: 'rotate(2.2deg)', offset: 0.6 },
                  { transform: 'rotate(-0.6deg)', offset: 0.8 },
                  { transform: 'rotate(0deg)' },
                ],
                { duration: 1900, easing: 'ease-in-out' },
              );
            }
            after(1700, () => settle(() => setPatch('blink', false)));
          }
        }
        after(reduced ? rand(14000, 22000) : rand(8000, 14000), drowse);
      };
      after(rand(4000, 7000), drowse);
    }

    // Cooking: stir frames, steam above the pot.
    if (sprite.pose === 'cook') {
      const pot = sprite.anchors.pot;
      if (pot) {
        [-24, 0, 24].forEach((dx, i) =>
          addAmbient('steam', steam(1.25 + (i % 2) * 0.2), [pot[0] + dx, pot[1] - 6], i),
        );
      }
      if (!reduced) {
        let stirFrame = false;
        const stir = (): void => {
          if (free() && !busy) {
            stirFrame = !stirFrame;
            if (!stirFrame || !showFrame('stir')) showFrame(null);
          }
          after(stirFrame ? 380 : 440, stir);
        };
        after(400, stir);
      }
    }

    // Typing on the laptop in bursts.
    if (kinds.has('type')) {
      const burst = (): void => {
        const end = rand(1500, 4000);
        let elapsed = 0;
        const key = (): void => {
          if (free()) setPatch('type', !patchesOn.has('type'));
          const step = reduced ? 700 : rand(120, 220);
          elapsed += step;
          if (elapsed < end) {
            after(step, key);
          } else {
            if (free()) setPatch('type', false);
            after(rand(700, 2200), burst);
          }
        };
        key();
      };
      after(rand(300, 900), burst);
    }

    // Asleep: floating z's.
    if (sprite.pose === 'lie-sleep') {
      const head = sprite.anchors.headTop;
      [0, 1, 2].forEach((i) =>
        addAmbient('z', zGlyph(0.8 + i * 0.22), [head[0] + 40 + i * 16, head[1] + 8 - i * 20], i),
      );
    }

    return () => {
      stopped = true;
      for (const id of own) {
        window.clearTimeout(id);
        timers.delete(id);
      }
      for (const node of nodes) node.remove();
      stopIdleMotion();
      patchesOn.clear();
      if (base) showing = base.id;
      render();
    };
  };

  function startIdle(): void {
    if (destroyed || paused || !base || idleStop) return;
    idleStop = runIdle(base);
  }

  function stopIdle(): void {
    idleStop?.();
    idleStop = null;
  }

  // ---------------------------------------------------------------- reactions
  let lastHand: 0 | 1 = 0;

  const endReaction = (): void => {
    const run = reaction;
    if (!run) return;
    reaction = null;
    for (const id of run.timers) window.clearTimeout(id);
    for (const animation of run.animations) animation.cancel();
    for (const node of run.nodes) node.remove();
    delete root.dataset.reaction;
    patchesOn.clear();
    if (base) showing = base.id;
    render();
    run.resolve();
  };

  const addCue = (run: Running, cue: FxCue): void => {
    const holder = svgEl('g', { transform: `translate(${cue.at[0]} ${cue.at[1]})` });
    const inner = svgEl('g', { class: 'sr-char__fx-item' });
    inner.append(cue.make());
    holder.append(inner);
    fxLayer.append(holder);
    run.nodes.push(holder);
    if (typeof inner.animate !== 'function') return;
    run.animations.add(
      inner.animate(cue.frames, {
        duration: cue.timing.duration,
        delay: cue.timing.delay ?? 0,
        easing: cue.timing.easing ?? 'ease-out',
        iterations: cue.timing.iterations ?? 1,
        fill: 'both',
      }),
    );
  };

  const play = (id: ReactionId): Promise<void> => {
    endReaction();
    if (destroyed || paused) return Promise.resolve();
    const sprite = base ?? pending ?? baseSprite(wantPose, wantOutfit);
    const kinds = patchesOf(sprite);
    const stage: ReactionStage = {
      pose: sprite.pose,
      reduced,
      anchors: sprite.anchors,
      variantAnchors: (name) => variantOf(sprite, name)?.anchors,
      canShow: (name) => {
        const variant = variantOf(sprite, name);
        return base === sprite && !!variant && layers.get(variant.id)?.isReady === true;
      },
      hasPatch: (kind) => base === sprite && kinds.has(kind),
      hand: lastHand,
    };
    const script = scriptFor(id, stage);
    stopIdleMotion();
    patchesOn.clear();
    if (base) showing = base.id;
    render();
    return new Promise<void>((resolve) => {
      const run: Running = { id, resolve, timers: new Set(), animations: new Set(), nodes: [] };
      reaction = run;
      root.dataset.reaction = id;
      const at = (ms: number, action: () => void): void => {
        const timer = window.setTimeout(() => {
          run.timers.delete(timer);
          if (reaction === run) action();
        }, ms);
        run.timers.add(timer);
      };
      if (script.motion && typeof root.animate === 'function') {
        run.animations.add(
          root.animate(script.motion, { duration: script.duration, easing: script.easing }),
        );
      }
      const { variant, flip } = script;
      if (variant) {
        at(variant.from, () => showFrame(variant.name));
        at(variant.to, () => showFrame(null));
      }
      for (const patch of script.patches) {
        if (patch.every) {
          const { kind, every } = patch;
          const count = Math.floor((patch.to - patch.from) / every);
          for (let i = 0; i <= count; i++) {
            at(patch.from + i * every, () => setPatch(kind, i % 2 === 0 && i < count));
          }
        } else {
          at(patch.from, () => setPatch(patch.kind, true));
          at(patch.to, () => setPatch(patch.kind, false));
        }
      }
      if (flip) {
        const count = Math.floor(script.duration / flip.every);
        for (let i = 1; i < count; i++) {
          at(i * flip.every, () => (i % 2 === 1 ? showFrame(flip.name) : showFrame(null)));
        }
      }
      for (const cue of script.fx) addCue(run, cue);
      at(script.duration, endReaction);
    });
  };

  // ---------------------------------------------------------------- input
  const listeners = new Set<(e: InteractionEvent) => void>();
  const emit = (event: InteractionEvent): void => {
    if (destroyed || paused) return;
    if (event.zone === 'hand-right') lastHand = 0;
    if (event.zone === 'hand-left') lastHand = 1;
    for (const listener of [...listeners]) listener(event);
  };
  const recognizer = createGestureRecognizer(emit, (ms, run) => {
    const id = window.setTimeout(run, ms);
    return () => window.clearTimeout(id);
  });
  let activePointer: number | null = null;

  const zoneOf = (target: EventTarget | null): ZoneId | null => {
    const zone =
      target instanceof Element ? target.closest('[data-zone]')?.getAttribute('data-zone') : null;
    return zone && (ZONE_IDS as readonly string[]).includes(zone) ? (zone as ZoneId) : null;
  };
  const sampleOf = (event: PointerEvent, zone: ZoneId | null) => ({
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    t: event.timeStamp,
    zone,
  });

  const onPointerDown = (event: PointerEvent): void => {
    if (destroyed || paused || activePointer !== null || event.isPrimary === false) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const zone = zoneOf(event.target);
    if (!zone) return;
    // No text selection, focus change or emulated mouse events from a touch on the character.
    event.preventDefault();
    activePointer = event.pointerId;
    recognizer.down(sampleOf(event, zone));
  };
  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId === activePointer) recognizer.move(sampleOf(event, null));
  };
  const onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== activePointer) return;
    activePointer = null;
    recognizer.up(sampleOf(event, null));
  };
  const onPointerCancel = (event: PointerEvent): void => {
    if (event.pointerId !== activePointer) return;
    activePointer = null;
    recognizer.cancel();
  };
  const onContextMenu = (event: Event): void => event.preventDefault();

  const shake = createShakeDetector(() => emit({ zone: null, gesture: 'shake' }));
  const onMotion = (event: DeviceMotionEvent): void => {
    if (paused || destroyed) return;
    shake.sample(
      { acceleration: event.acceleration, withGravity: event.accelerationIncludingGravity },
      event.timeStamp,
    );
  };

  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
  window.addEventListener('devicemotion', onMotion);

  // ---------------------------------------------------------------- pose and outfit
  // Nothing loads before the first setPose/setOutfit: a default look could cost a wasted decode
  // on a slow start.
  let wantPose: PoseId = 'stand';
  let wantOutfit: OutfitId = 'casual-jacket';
  let queued = false;

  const apply = (): void => {
    queued = false;
    if (destroyed) return;
    root.dataset.pose = wantPose;
    rig.dataset.pose = wantPose;
    root.dataset.outfit = shownOutfit(wantPose, wantOutfit);
    const next = baseSprite(wantPose, wantOutfit);
    if ((pending ?? base)?.id === next.id) return;
    endReaction();
    // The hit zones come from the metadata: touchable at once, before the image has loaded.
    drawZones(next);
    void swapTo(next);
  };
  const request = (): void => {
    if (queued) return;
    queued = true;
    // setPose and setOutfit of the same tick resolve to one sprite.
    queueMicrotask(apply);
  };

  const self = { pose: () => wantPose };
  activeCharacter = self;

  return {
    element: root,
    setPose(pose) {
      wantPose = pose;
      request();
    },
    setOutfit(outfit) {
      wantOutfit = outfit;
      request();
    },
    play,
    onInteract(callback) {
      listeners.add(callback);
      return () => {
        listeners.delete(callback);
      };
    },
    setPaused(next) {
      if (destroyed || next === paused) return;
      paused = next;
      root.toggleAttribute('data-paused', next);
      rig.toggleAttribute('data-paused', next);
      if (next) {
        endReaction();
        stopIdle();
        recognizer.reset();
        shake.reset();
        activePointer = null;
      } else {
        startIdle();
      }
    },
    destroy() {
      if (destroyed) return;
      endReaction();
      stopIdle();
      stopWarmUp();
      recognizer.reset();
      destroyed = true;
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      listeners.clear();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('devicemotion', onMotion);
      rig.remove();
      stopFollowingLocale();
      if (activeCharacter === self) activeCharacter = null;
    },
  };
}

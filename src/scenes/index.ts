/**
 * STUB written by session 01; owner: session 03 (T30–T33).
 * One gradient per lighting, the location name, a live clock and the character slot placed per
 * (location, pose) in % of the stage. Real backgrounds, ambient animation and cross-fades replace it.
 */
import type { Clock, LocationId, PoseId, SceneState, SceneView } from '../contracts';
import './scenes.css';

export type { SceneView } from '../contracts';

const LOCATION_LABELS: Record<LocationId, string> = {
  bedroom: 'Bedroom',
  'street-morning': 'Street',
  office: 'Office',
  cafe: 'Café',
  kitchen: 'Kitchen',
  'night-food-street': 'Night food street',
};

/** Character slot box in % of the stage. */
interface SlotBox {
  left: number;
  bottom: number;
  height: number;
}

const DEFAULT_SLOT: SlotBox = { left: 50, bottom: 7, height: 56 };
const POSE_SLOTS: Partial<Record<PoseId, SlotBox>> = {
  'lie-sleep': { left: 50, bottom: 12, height: 64 },
  'sit-laptop': { left: 50, bottom: 6, height: 54 },
};
/** Per-location overrides of the pose slots. */
const LOCATION_SLOTS: Partial<Record<LocationId, Partial<Record<PoseId, SlotBox>>>> = {};
/** Widest character box, in % of the stage width. */
const MAX_SLOT_WIDTH = 92;

const pad2 = (n: number): string => String(n).padStart(2, '0');

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

export function createSceneView(
  host: HTMLElement,
  opts: { clock: Clock; reducedMotion: boolean },
): SceneView {
  const root = element('div', 'sr-scene');
  const background = element('div', 'sr-scene__bg');
  const floor = element('div', 'sr-scene__floor');
  const label = element('p', 'sr-scene__label');
  const clock = element('time', 'sr-scene__clock');
  const characterSlot = element('div', 'sr-scene__character');
  root.classList.toggle('is-reduced-motion', opts.reducedMotion);
  root.append(background, floor, characterSlot, label, clock);
  host.append(root);

  const renderClock = (): void => {
    const now = opts.clock.now();
    clock.textContent = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  };
  let timer: number | undefined;
  const start = (): void => {
    renderClock();
    timer ??= window.setInterval(renderClock, 1000);
  };
  const stop = (): void => {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
  };
  const unsubscribe = opts.clock.onJump(renderClock);
  start();

  return {
    characterSlot,
    show(state: SceneState) {
      root.dataset.scene = state.scene;
      root.dataset.location = state.location;
      root.dataset.lighting = state.lighting;
      label.textContent = LOCATION_LABELS[state.location];
      const box =
        LOCATION_SLOTS[state.location]?.[state.pose] ?? POSE_SLOTS[state.pose] ?? DEFAULT_SLOT;
      characterSlot.style.left = `${box.left}%`;
      characterSlot.style.bottom = `${box.bottom}%`;
      // Height in % of the stage, capped so that the 2:3 box never gets wider than 92 % of the stage
      // on tall, narrow phones. The plain percentage stays when container units are unsupported.
      characterSlot.style.height = `${box.height}%`;
      characterSlot.style.height = `min(${box.height}%, ${MAX_SLOT_WIDTH * 1.5}cqw)`;
      renderClock();
    },
    setPaused(paused) {
      root.classList.toggle('is-paused', paused);
      if (paused) stop();
      else start();
    },
    destroy() {
      stop();
      unsubscribe();
      root.remove();
    },
  };
}

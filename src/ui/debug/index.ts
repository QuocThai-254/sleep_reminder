/**
 * STUB written by session 01; owner: session 04 (T15).
 * Web preview only (`?debug=1`; never in the Android build): jump to each scene, change the clock
 * speed, back to the real time. Plan view, test notifications, screen-event injection and data reset
 * come with T15 (PROJECT AC8.2).
 */
import type { Platform, SceneId, TimeTravelClock } from '../../contracts';
import { SCENE_IDS, TEST_IDS } from '../../contracts';
import './debug.css';

/** A representative local time inside each scene. */
const SCENE_TIMES: Record<SceneId, readonly [number, number]> = {
  sleep: [2, 0],
  'wake-up': [8, 10],
  morning: [9, 30],
  lunch: [12, 0],
  afternoon: [15, 0],
  evening: [19, 30],
  'night-chill': [22, 30],
};
const SPEEDS = [1, 60, 600] as const;

const pad2 = (n: number): string => String(n).padStart(2, '0');

function button(label: string, onClick: () => void): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  node.addEventListener('click', onClick);
  return node;
}

export function mountDebugPanel(
  host: HTMLElement,
  deps: { clock: TimeTravelClock; platform: Platform; seed: string },
): () => void {
  const { clock } = deps;
  const panel = document.createElement('details');
  panel.className = 'sr-debug';
  panel.dataset.testid = TEST_IDS.debugPanel;
  const summary = document.createElement('summary');
  summary.textContent = 'Debug';
  const time = document.createElement('output');
  time.className = 'sr-debug__time';
  const scenes = document.createElement('div');
  scenes.className = 'sr-debug__row';
  for (const scene of SCENE_IDS) {
    const [hours, minutes] = SCENE_TIMES[scene];
    const jump = button(scene, () => {
      const now = clock.now();
      clock.travel(new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes));
    });
    jump.dataset.scene = scene;
    scenes.append(jump);
  }
  const speeds = document.createElement('div');
  speeds.className = 'sr-debug__row';
  for (const speed of SPEEDS) speeds.append(button(`×${speed}`, () => clock.setSpeed(speed)));
  speeds.append(button('Now', () => clock.reset()));
  const info = document.createElement('p');
  info.className = 'sr-debug__info';
  info.textContent = `${deps.platform.kind} · seed ${deps.seed.slice(0, 8)}…`;
  panel.append(summary, time, scenes, speeds, info);
  host.append(panel);

  const render = (): void => {
    const now = clock.now();
    const { speed } = clock.state();
    time.textContent = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())} ×${speed}`;
  };
  render();
  const timer = window.setInterval(render, 500);
  const unsubscribe = clock.onJump(render);

  return () => {
    window.clearInterval(timer);
    unsubscribe();
    panel.remove();
  };
}

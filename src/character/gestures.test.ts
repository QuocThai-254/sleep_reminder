import { describe, expect, it } from 'vitest';
import type { InteractionEvent, ZoneId } from '../contracts';
import type { GestureRecognizer, PointerSample } from './gestures';
import { createGestureRecognizer, createShakeDetector } from './gestures';

/** A recognizer driven by a manual clock (ms). */
function setup(): {
  events: InteractionEvent[];
  g: GestureRecognizer;
  at: (t: number) => void;
  press: (zone: ZoneId | null, x: number, y: number, t: number, id?: number) => PointerSample;
} {
  const events: InteractionEvent[] = [];
  let now = 0;
  let timers: { due: number; run: () => void; live: boolean }[] = [];
  const g = createGestureRecognizer(
    (event) => events.push(event),
    (ms, run) => {
      const timer = { due: now + ms, run, live: true };
      timers.push(timer);
      return () => {
        timer.live = false;
      };
    },
  );
  return {
    events,
    g,
    at(t) {
      now = t;
      const due = timers.filter((timer) => timer.live && timer.due <= t);
      timers = timers.filter((timer) => !due.includes(timer));
      for (const timer of due) timer.run();
    },
    press: (zone, x, y, t, id = 1) => ({ id, x, y, t, zone }),
  };
}

describe('gesture recognizer', () => {
  it('reports a tap at once, then upgrades a quick series to double and triple taps', () => {
    const { events, g, at, press } = setup();
    for (const [down, up] of [
      [0, 40],
      [140, 180],
      [280, 320],
      [420, 460],
    ] as const) {
      at(down);
      g.down(press('head', 100, 100, down));
      at(up);
      g.up(press(null, 102, 101, up));
    }
    expect(events.map((e) => e.gesture)).toEqual(['tap', 'double-tap', 'triple-tap', 'tap']);
    expect(events.every((e) => e.zone === 'head')).toBe(true);
  });

  it('starts a new series after a pause or far away', () => {
    const { events, g, press } = setup();
    g.down(press('body', 100, 100, 0));
    g.up(press(null, 100, 100, 40));
    g.down(press('body', 100, 100, 500));
    g.up(press(null, 100, 100, 540));
    g.down(press('feet', 100, 160, 640));
    g.up(press(null, 100, 160, 680));
    expect(events.map((e) => `${e.zone}:${e.gesture}`)).toEqual([
      'body:tap',
      'body:tap',
      'feet:tap',
    ]);
  });

  it('reports a long press after 600 ms while the finger is still down, and no tap', () => {
    const { events, g, at, press } = setup();
    g.down(press('face', 50, 50, 0));
    at(599);
    expect(events).toEqual([]);
    at(600);
    expect(events).toEqual([{ zone: 'face', gesture: 'long-press' }]);
    at(800);
    g.up(press(null, 50, 50, 800));
    expect(events).toHaveLength(1);
  });

  it('a press released before 600 ms is a tap', () => {
    const { events, g, at, press } = setup();
    g.down(press('hand-left', 50, 50, 0));
    at(590);
    g.up(press(null, 50, 50, 590));
    at(700);
    expect(events).toEqual([{ zone: 'hand-left', gesture: 'tap' }]);
  });

  it('moving beyond the slop cancels the long press', () => {
    const { events, g, at, press } = setup();
    g.down(press('body', 50, 50, 0));
    g.move(press(null, 70, 50, 100));
    at(700);
    g.up(press(null, 70, 50, 900));
    expect(events).toEqual([]);
  });

  it.each([
    ['swipe-left', -120, 10],
    ['swipe-right', 120, -10],
    ['swipe-up', 8, -90],
    ['swipe-down', -8, 90],
  ] as const)('recognises %s by its main direction', (gesture, dx, dy) => {
    const { events, g, at, press } = setup();
    g.down(press('body', 200, 300, 0));
    at(100);
    g.move(press(null, 200 + dx / 2, 300 + dy / 2, 100));
    at(200);
    g.up(press(null, 200 + dx, 300 + dy, 200));
    expect(events).toEqual([{ zone: 'body', gesture }]);
  });

  it('ignores short drags and very slow swipes', () => {
    const { events, g, at, press } = setup();
    g.down(press('body', 0, 0, 0));
    g.up(press(null, 30, 0, 100));
    g.down(press('body', 0, 0, 1000));
    g.move(press(null, 100, 0, 1500));
    at(2600);
    g.up(press(null, 200, 0, 2600));
    expect(events).toEqual([]);
  });

  it('a slow but deliberate drag (under 1.5 s) is still a swipe', () => {
    const { events, g, at, press } = setup();
    g.down(press('feet', 0, 0, 0));
    g.move(press(null, 0, 40, 500));
    at(1200);
    g.up(press(null, 0, 120, 1200));
    expect(events).toEqual([{ zone: 'feet', gesture: 'swipe-down' }]);
  });

  it('ignores presses outside the zones, a second finger and cancelled pointers', () => {
    const { events, g, at, press } = setup();
    g.down(press(null, 0, 0, 0));
    g.up(press(null, 0, 0, 40));
    g.down(press('head', 0, 0, 100, 1));
    g.down(press('feet', 50, 50, 110, 2));
    g.up(press(null, 50, 50, 130, 2));
    g.cancel();
    at(1000);
    g.up(press(null, 0, 0, 1000, 1));
    expect(events).toEqual([]);
  });
});

describe('shake detector', () => {
  const reading = (x: number) => ({ acceleration: { x, y: 0, z: 0 } });

  it('reports one shake for quick jolts in alternating directions', () => {
    let shakes = 0;
    const shake = createShakeDetector(() => shakes++);
    for (let i = 0; i < 12; i++) shake.sample(reading(i % 2 === 0 ? 30 : -30), i * 50);
    expect(shakes).toBe(1);
    shake.sample(reading(30), 2000);
    shake.sample(reading(-30), 2050);
    shake.sample(reading(30), 2100);
    expect(shakes).toBe(2);
  });

  it('ignores gentle motion and jolts in one direction', () => {
    let shakes = 0;
    const shake = createShakeDetector(() => shakes++);
    for (let i = 0; i < 12; i++) shake.sample(reading(i % 2 === 0 ? 8 : -8), i * 50);
    for (let i = 0; i < 12; i++) shake.sample(reading(30), 1000 + i * 50);
    expect(shakes).toBe(0);
  });

  it('falls back to acceleration with gravity when linear acceleration is missing', () => {
    let shakes = 0;
    const shake = createShakeDetector(() => shakes++);
    const missing = { x: null, y: null, z: null };
    for (let i = 0; i < 12; i++) {
      const x = i === 0 ? 0 : i % 2 === 0 ? 30 : -30;
      shake.sample({ acceleration: missing, withGravity: { x, y: 9.81, z: 0 } }, i * 50);
    }
    expect(shakes).toBe(1);
  });
});

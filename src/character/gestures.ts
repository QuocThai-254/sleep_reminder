/**
 * Gesture recognition (PROJECT AC4.1), free of the DOM so it can be unit-tested: the character feeds
 * it pointer samples (CSS px, event time stamps) and device-motion samples.
 * Taps are reported at once and a quick series upgrades them: tap → double-tap → triple-tap.
 */
import type { GestureId, InteractionEvent, ZoneId } from '../contracts';

export interface GestureOptions {
  /** A still press this long is a long press (AC4.1: ≥ 600 ms). */
  longPressMs: number;
  /** Movement (px) a tap or long press may have. */
  slop: number;
  /** Shortest swipe (px). */
  swipeMin: number;
  /** Slowest swipe (ms from press to release). */
  swipeMaxMs: number;
  /** Longest pause between a release and the next press of a tap series (ms). */
  multiTapGapMs: number;
  /** Largest distance between the taps of a series (px). */
  multiTapSlop: number;
}

export const GESTURE_DEFAULTS: Readonly<GestureOptions> = {
  longPressMs: 600,
  slop: 12,
  swipeMin: 36,
  // Generous: a slow, deliberate drag across him still counts as a swipe.
  swipeMaxMs: 1500,
  multiTapGapMs: 350,
  multiTapSlop: 40,
};

export interface PointerSample {
  id: number;
  x: number;
  y: number;
  /** Event time stamp (ms). */
  t: number;
  /** Zone under the pointer when it went down (only the press uses it). */
  zone: ZoneId | null;
}

/** One-shot timer: returns a function that cancels it. */
export type SetTimer = (ms: number, run: () => void) => () => void;

export interface GestureRecognizer {
  down(sample: PointerSample): void;
  move(sample: PointerSample): void;
  up(sample: PointerSample): void;
  /** The pointer was lost (`pointercancel`, pause): forget the press, report nothing. */
  cancel(): void;
  /** Also forgets the tap series. */
  reset(): void;
}

interface Press {
  id: number;
  x0: number;
  y0: number;
  t0: number;
  zone: ZoneId;
  travel: number;
  long: boolean;
  stopTimer: () => void;
}

const TAPS: readonly GestureId[] = ['tap', 'double-tap', 'triple-tap'];

export function createGestureRecognizer(
  emit: (event: InteractionEvent) => void,
  setTimer: SetTimer,
  options: Partial<GestureOptions> = {},
): GestureRecognizer {
  const o = { ...GESTURE_DEFAULTS, ...options };
  let press: Press | null = null;
  let series: { count: number; x: number; y: number; upAt: number } | null = null;

  const track = (current: Press, sample: PointerSample): void => {
    current.travel = Math.max(
      current.travel,
      Math.hypot(sample.x - current.x0, sample.y - current.y0),
    );
    if (current.travel > o.slop) current.stopTimer();
  };

  const cancel = (): void => {
    press?.stopTimer();
    press = null;
  };

  return {
    down(sample) {
      // One finger at a time; a second finger and presses outside the zones are ignored.
      if (press || sample.zone === null) return;
      const current: Press = {
        id: sample.id,
        x0: sample.x,
        y0: sample.y,
        t0: sample.t,
        zone: sample.zone,
        travel: 0,
        long: false,
        stopTimer: () => undefined,
      };
      current.stopTimer = setTimer(o.longPressMs, () => {
        if (press !== current || current.travel > o.slop) return;
        current.long = true;
        series = null;
        emit({ zone: current.zone, gesture: 'long-press' });
      });
      press = current;
    },
    move(sample) {
      if (press && sample.id === press.id) track(press, sample);
    },
    up(sample) {
      const current = press;
      if (!current || sample.id !== current.id) return;
      track(current, sample);
      cancel();
      if (current.long) return;
      const dx = sample.x - current.x0;
      const dy = sample.y - current.y0;
      if (Math.hypot(dx, dy) >= o.swipeMin && sample.t - current.t0 <= o.swipeMaxMs) {
        series = null;
        const gesture: GestureId =
          Math.abs(dx) >= Math.abs(dy)
            ? dx < 0
              ? 'swipe-left'
              : 'swipe-right'
            : dy < 0
              ? 'swipe-up'
              : 'swipe-down';
        emit({ zone: current.zone, gesture });
        return;
      }
      if (current.travel > o.slop) {
        // A drag that is neither a tap nor a swipe.
        series = null;
        return;
      }
      const continues =
        series !== null &&
        series.count < TAPS.length &&
        current.t0 - series.upAt <= o.multiTapGapMs &&
        Math.hypot(current.x0 - series.x, current.y0 - series.y) <= o.multiTapSlop;
      const count = continues && series ? series.count + 1 : 1;
      series = { count, x: current.x0, y: current.y0, upAt: sample.t };
      emit({ zone: current.zone, gesture: TAPS[count - 1] ?? 'tap' });
    },
    cancel,
    reset() {
      cancel();
      series = null;
    },
  };
}

export interface MotionVector {
  x: number | null;
  y: number | null;
  z: number | null;
}

export interface ShakeOptions {
  /** Acceleration (m/s², gravity removed) that counts as a jolt. */
  threshold: number;
  /** Jolts in alternating directions that make a shake. */
  jolts: number;
  /** They must happen within this time (ms). */
  windowMs: number;
  /** Quiet time after a shake (ms). */
  cooldownMs: number;
}

export const SHAKE_DEFAULTS: Readonly<ShakeOptions> = {
  threshold: 14,
  jolts: 3,
  windowMs: 900,
  cooldownMs: 1500,
};

export interface ShakeDetector {
  /** One `devicemotion` reading at time `t` (ms). */
  sample(
    reading: { acceleration?: MotionVector | null; withGravity?: MotionVector | null },
    t: number,
  ): void;
  reset(): void;
}

const finite = (v: MotionVector | null | undefined): v is { x: number; y: number; z: number } =>
  !!v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

/** Shake detection from device motion: quick jolts that reverse direction (AC4.1). */
export function createShakeDetector(
  onShake: () => void,
  options: Partial<ShakeOptions> = {},
): ShakeDetector {
  const o = { ...SHAKE_DEFAULTS, ...options };
  let gravity: [number, number, number] | null = null;
  let jolts: { t: number; axis: number; sign: number }[] = [];
  let quietUntil = Number.NEGATIVE_INFINITY;

  return {
    sample(reading, t) {
      let a: [number, number, number];
      if (finite(reading.acceleration)) {
        a = [reading.acceleration.x, reading.acceleration.y, reading.acceleration.z];
      } else if (finite(reading.withGravity)) {
        // No linear acceleration: remove a low-passed gravity estimate.
        const g = reading.withGravity;
        gravity = gravity
          ? [
              gravity[0] * 0.8 + g.x * 0.2,
              gravity[1] * 0.8 + g.y * 0.2,
              gravity[2] * 0.8 + g.z * 0.2,
            ]
          : [g.x, g.y, g.z];
        a = [g.x - gravity[0], g.y - gravity[1], g.z - gravity[2]];
      } else {
        return;
      }
      let axis = 0;
      for (let i = 1; i < 3; i++) if (Math.abs(a[i]!) > Math.abs(a[axis]!)) axis = i;
      const value = a[axis]!;
      if (Math.abs(value) < o.threshold || t < quietUntil) return;
      jolts = jolts.filter((jolt) => t - jolt.t <= o.windowMs);
      const sign = Math.sign(value);
      const last = jolts.at(-1);
      if (last && last.axis === axis && last.sign === sign) return;
      jolts.push({ t, axis, sign });
      if (jolts.length >= o.jolts) {
        jolts = [];
        quietUntil = t + o.cooldownMs;
        onShake();
      }
    },
    reset() {
      gravity = null;
      jolts = [];
      quietUntil = Number.NEGATIVE_INFINITY;
    },
  };
}

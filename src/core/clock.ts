import type { TimeTravelClock } from '../contracts';

/**
 * The app clock. It follows the device clock until it is told to travel or to run faster
 * (debug panel, `?debug=1&at=…&speed=…`).
 * This is the only module allowed to read the system time (AGENTS.md §4).
 */
export function createClock(): TimeTravelClock {
  const listeners = new Set<() => void>();
  let anchorReal = Date.now();
  let anchorVirtual = anchorReal;
  let speed = 1;

  const virtualNow = (): number => anchorVirtual + (Date.now() - anchorReal) * speed;
  const rebase = (virtual: number): void => {
    anchorReal = Date.now();
    anchorVirtual = virtual;
  };
  const emitJump = (): void => {
    for (const cb of [...listeners]) cb();
  };

  return {
    now: () => new Date(virtualNow()),
    onJump(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    travel(to) {
      if (!Number.isFinite(to.getTime())) throw new RangeError('Cannot travel to an invalid date.');
      rebase(to.getTime());
      emitJump();
    },
    setSpeed(next) {
      if (!Number.isFinite(next) || next <= 0) {
        throw new RangeError(`Clock speed must be a positive number, got ${next}.`);
      }
      rebase(virtualNow());
      speed = next;
      emitJump();
    },
    reset() {
      const real = Date.now();
      anchorReal = real;
      anchorVirtual = real;
      speed = 1;
      emitJump();
    },
    state: () => ({ offsetMs: Math.round(virtualNow() - Date.now()), speed }),
  };
}

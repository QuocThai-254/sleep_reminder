/**
 * Touch, mouse, pen and shake input for the character (owner: session 06).
 * Touch and pen go through the Chrome DevTools Protocol so they produce real pointer and touch
 * events with the right `pointerType` (Chromium/Edge only, like the whole suite). Each event carries
 * the time stamp of its place in the gesture: on a busy machine every dispatch waits for the page,
 * and without the stamps a 200 ms swipe reached the app as a 5–18 s drag or a long press.
 */
import type { CDPSession, Page } from '@playwright/test';
import type { ZoneId } from '../../../src/contracts/index.ts';
import { TEST_IDS, ZONE_IDS } from '../../../src/contracts/index.ts';

export interface Point {
  x: number;
  y: number;
}

export type SwipeDirection = 'left' | 'right' | 'up' | 'down';

/** Unit vector of each swipe direction in screen coordinates. */
const DIRECTIONS: Record<SwipeDirection, readonly [number, number]> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

const pause = (page: Page, ms: number): Promise<void> => page.waitForTimeout(ms);

export class Gestures {
  private readonly page: Page;
  private readonly cdp: CDPSession;

  private constructor(page: Page, cdp: CDPSession) {
    this.page = page;
    this.cdp = cdp;
  }

  static async attach(page: Page): Promise<Gestures> {
    return new Gestures(page, await page.context().newCDPSession(page));
  }

  /** One touch event stamped at `at` (epoch ms), its nominal time within the gesture. */
  private async touch(
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    point: Point | undefined,
    at: number,
  ): Promise<void> {
    await this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: point ? [{ x: point.x, y: point.y, id: 1, radiusX: 4, radiusY: 4 }] : [],
      timestamp: at / 1000,
    });
  }

  /** `start`: nominal time of the press (epoch ms); never later than now, so no stamp lies ahead. */
  async tap(point: Point, holdMs = 40, start = Date.now()): Promise<void> {
    await this.touch('touchStart', point, start);
    await pause(this.page, holdMs);
    await this.touch('touchEnd', undefined, start + holdMs);
  }

  /** `count` taps on the same spot, `gapMs` apart (double tap = 2, triple tap = 3). */
  async multiTap(point: Point, count: number, gapMs = 100): Promise<void> {
    const holdMs = 40;
    const start = Date.now();
    for (let i = 0; i < count; i++) {
      if (i > 0) await pause(this.page, gapMs);
      await this.tap(point, holdMs, start + i * (holdMs + gapMs));
    }
  }

  /** Long press: PROJECT AC4.1 requires ≥ 600 ms. */
  async longPress(point: Point, holdMs = 800): Promise<void> {
    await this.tap(point, holdMs);
  }

  async swipe(
    from: Point,
    direction: SwipeDirection,
    distance = 160,
    durationMs = 200,
  ): Promise<void> {
    const [ux, uy] = DIRECTIONS[direction];
    const steps = 8;
    const start = Date.now();
    await this.touch('touchStart', from, start);
    for (let i = 1; i <= steps; i++) {
      await pause(this.page, durationMs / steps);
      const travelled = (distance * i) / steps;
      await this.touch(
        'touchMove',
        { x: from.x + ux * travelled, y: from.y + uy * travelled },
        start + (durationMs * i) / steps,
      );
    }
    await this.touch('touchEnd', undefined, start + durationMs);
  }

  async mouseClick(point: Point): Promise<void> {
    await this.page.mouse.click(point.x, point.y);
  }

  async penTap(point: Point): Promise<void> {
    const base = {
      x: point.x,
      y: point.y,
      button: 'left' as const,
      clickCount: 1,
      pointerType: 'pen' as const,
    };
    const start = Date.now();
    await this.cdp.send('Input.dispatchMouseEvent', {
      ...base,
      type: 'mousePressed',
      buttons: 1,
      timestamp: start / 1000,
    });
    await pause(this.page, 40);
    await this.cdp.send('Input.dispatchMouseEvent', {
      ...base,
      type: 'mouseReleased',
      buttons: 0,
      timestamp: (start + 40) / 1000,
    });
  }

  /** A strong left-right shake: twelve `devicemotion` events 50 ms apart. */
  async shake(): Promise<void> {
    await this.page.evaluate(async () => {
      for (let i = 0; i < 12; i++) {
        const x = i % 2 === 0 ? 30 : -30;
        window.dispatchEvent(
          new DeviceMotionEvent('devicemotion', {
            acceleration: { x, y: 0, z: 0 },
            accelerationIncludingGravity: { x, y: 9.81, z: 0 },
            rotationRate: { alpha: 0, beta: 0, gamma: 0 },
            interval: 50,
          }),
        );
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    });
  }
}

/**
 * A point that hit-tests to `zone` on the character, as close to the zone's centre as possible,
 * or `null` when the zone is not visible or covered (for example by the debug panel).
 */
export async function zonePoint(page: Page, zone: ZoneId): Promise<Point | null> {
  return page.evaluate(
    ({ zone: wanted, characterId }) => {
      const root = document.querySelector(`[data-testid="${characterId}"]`);
      const element = root?.querySelector(`[data-zone="${wanted}"]`);
      if (!root || !element) return null;
      const rect = element.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return null;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const steps = 16;
      const candidates: { x: number; y: number; d: number }[] = [];
      for (let i = 1; i < steps; i++) {
        for (let j = 1; j < steps; j++) {
          const x = rect.left + (rect.width * i) / steps;
          const y = rect.top + (rect.height * j) / steps;
          candidates.push({ x, y, d: (x - cx) ** 2 + (y - cy) ** 2 });
        }
      }
      candidates.sort((a, b) => a.d - b.d);
      for (const { x, y } of candidates) {
        if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) continue;
        const hit = document.elementFromPoint(x, y);
        if (
          hit &&
          root.contains(hit) &&
          hit.closest('[data-zone]')?.getAttribute('data-zone') === wanted
        ) {
          return { x: Math.round(x), y: Math.round(y) };
        }
      }
      return null;
    },
    { zone, characterId: TEST_IDS.character },
  );
}

/** Zones that can be touched in the current pose (hidden zones are skipped). */
export async function touchableZones(page: Page): Promise<{ zone: ZoneId; point: Point }[]> {
  const found: { zone: ZoneId; point: Point }[] = [];
  for (const zone of ZONE_IDS) {
    const point = await zonePoint(page, zone);
    if (point) found.push({ zone, point });
  }
  return found;
}

/** A point that must hit `zone`; fails the test with a clear message otherwise. */
export async function requireZonePoint(page: Page, zone: ZoneId): Promise<Point> {
  const point = await zonePoint(page, zone);
  if (!point) throw new Error(`The "${zone}" hit zone cannot be touched on the stage.`);
  return point;
}

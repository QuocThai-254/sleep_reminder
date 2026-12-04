/**
 * Motion measurements (owner: session 06): how far the character moves, how much of the stage
 * changes between screenshots, and the frame rate. They work for any animation technique (CSS, Web
 * Animations, requestAnimationFrame, raster sprites) because they only look at the rendered result.
 */
import type { Locator, Page } from '@playwright/test';
import { TEST_IDS } from '../../../src/contracts/index.ts';

/**
 * Largest movement, in CSS px, of the box around the character's visible hit zones during
 * `durationMs`, sampled every animation frame and measured from the first sample.
 */
export async function characterDisplacement(page: Page, durationMs: number): Promise<number> {
  return page.evaluate(
    ({ durationMs: duration, characterId }) =>
      new Promise<number>((resolve) => {
        const root = document.querySelector(`[data-testid="${characterId}"]`);
        const zones = root ? [...root.querySelectorAll('[data-zone]')] : [];
        const box = (): DOMRect | null => {
          let left = Infinity;
          let top = Infinity;
          let right = -Infinity;
          let bottom = -Infinity;
          for (const zone of zones) {
            const rect = zone.getBoundingClientRect();
            if (rect.width < 1 || rect.height < 1) continue;
            left = Math.min(left, rect.left);
            top = Math.min(top, rect.top);
            right = Math.max(right, rect.right);
            bottom = Math.max(bottom, rect.bottom);
          }
          return left === Infinity ? null : new DOMRect(left, top, right - left, bottom - top);
        };
        const first = box();
        if (!first) {
          resolve(0);
          return;
        }
        let max = 0;
        const start = performance.now();
        const sample = (): void => {
          const current = box();
          if (current) {
            max = Math.max(
              max,
              Math.abs(current.left - first.left),
              Math.abs(current.top - first.top),
              Math.abs(current.right - first.right),
              Math.abs(current.bottom - first.bottom),
            );
          }
          if (performance.now() - start < duration) requestAnimationFrame(sample);
          else resolve(max);
        };
        requestAnimationFrame(sample);
      }),
    { durationMs, characterId: TEST_IDS.character },
  );
}

/**
 * Share of pixels whose colour changed between two PNG screenshots, for each pair of indexes in
 * `pairs` (0 = identical, 1 = every pixel changed). A pixel counts when its summed RGB difference is
 * above `minDelta` (48: a clear change; 6: a faint glow or steam). Decoded in the page, no dependencies.
 */
export async function compareImages(
  page: Page,
  images: readonly string[],
  pairs: readonly (readonly [number, number])[],
  minDelta = 48,
): Promise<number[]> {
  return page.evaluate(
    async ({ images: encoded, pairs: wanted, threshold }) => {
      const decode = async (base64: string): Promise<ImageData> => {
        const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d', {
          willReadFrequently: true,
        });
        if (!context) throw new Error('No 2D canvas.');
        context.drawImage(bitmap, 0, 0);
        return context.getImageData(0, 0, bitmap.width, bitmap.height);
      };
      const decoded = await Promise.all(encoded.map(decode));
      return wanted.map(([i, j]) => {
        const a = decoded[i]!;
        const b = decoded[j]!;
        const width = Math.min(a.width, b.width);
        const height = Math.min(a.height, b.height);
        let changed = 0;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const ia = (y * a.width + x) * 4;
            const ib = (y * b.width + x) * 4;
            const delta =
              Math.abs(a.data[ia]! - b.data[ib]!) +
              Math.abs(a.data[ia + 1]! - b.data[ib + 1]!) +
              Math.abs(a.data[ia + 2]! - b.data[ib + 2]!);
            if (delta > threshold) changed++;
          }
        }
        return changed / (width * height);
      });
    },
    { images, pairs, threshold: minDelta },
  );
}

/**
 * Takes `frames` screenshots of `target`, `intervalMs` apart, and returns the share of changed
 * pixels for each consecutive pair, or with `from: 'first'` of each later frame against the first one
 * (slow changes add up). `minDelta`: see `compareImages`.
 */
export async function screenshotChanges(
  page: Page,
  target: Locator,
  frames: number,
  intervalMs: number,
  minDelta = 48,
  from: 'previous' | 'first' = 'previous',
): Promise<number[]> {
  const shots: string[] = [];
  for (let i = 0; i < frames; i++) {
    if (i > 0) await page.waitForTimeout(intervalMs);
    shots.push((await target.screenshot({ caret: 'initial' })).toString('base64'));
  }
  return compareImages(
    page,
    shots,
    shots.slice(1).map((_, index) => [from === 'first' ? 0 : index, index + 1] as const),
    minDelta,
  );
}

/** Pairs of PNG screenshots (by index) that differ in less than `minChange` of their pixels. */
export async function distinctImages(
  page: Page,
  images: readonly string[],
  minChange: number,
): Promise<[number, number][]> {
  const pairs: [number, number][] = [];
  for (let i = 0; i < images.length; i++) {
    for (let j = i + 1; j < images.length; j++) pairs.push([i, j]);
  }
  const ratios = await compareImages(page, images, pairs);
  return pairs.filter((_, index) => ratios[index]! < minChange);
}

/** Animation frames per second over `durationMs` (requestAnimationFrame callbacks). */
export async function measureFps(page: Page, durationMs: number): Promise<number> {
  return page.evaluate(
    (duration) =>
      new Promise<number>((resolve) => {
        let frames = 0;
        let start = 0;
        const step = (time: number): void => {
          if (frames === 0) start = time;
          frames++;
          if (time - start < duration) requestAnimationFrame(step);
          else resolve(((frames - 1) * 1000) / (time - start));
        };
        requestAnimationFrame(step);
      }),
    durationMs,
  );
}

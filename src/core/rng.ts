/**
 * Seeded randomness (ARCHITECTURE §6, ADR-003). Every daily choice comes from (install seed, date), so
 * the web preview, the Android app and the tests agree without storing a schedule.
 */

/** xmur3 string hash: a generator of 32-bit seeds for `text`. */
function xmur3(text: string): () => number {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}

/** mulberry32: a generator of numbers in [0, 1). */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeded generator in [0, 1): xmur3 of `parts.join('|')` feeding mulberry32. */
export function rngFor(...parts: string[]): () => number {
  return mulberry32(xmur3(parts.join('|'))());
}

/** `floor(rand() * n)`: an integer in [0, n), clamped in case `rand` ever returns 1. */
export function randomIndex(rand: () => number, n: number): number {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`Expected a positive integer, got ${n}.`);
  return Math.min(n - 1, Math.floor(rand() * n));
}

/** One item of a non-empty list, chosen with `rand`. */
export function pick<T>(items: readonly T[], rand: () => number): T {
  return items[randomIndex(rand, items.length)] as T;
}

/** Fisher–Yates shuffle of a copy of `items`, driven by `rand`. */
export function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomIndex(rand, i + 1);
    const item = result[i] as T;
    result[i] = result[j] as T;
    result[j] = item;
  }
  return result;
}

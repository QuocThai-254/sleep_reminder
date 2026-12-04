/** @vitest-environment node */
import { describe, expect, it } from 'vitest';
import { pick, randomIndex, rngFor, shuffle } from './rng';

describe('rngFor', () => {
  it('matches an independent xmur3 + mulberry32 reference (ARCHITECTURE §6)', () => {
    const rand = rngFor('seed', 'lunch-location', '2026-12-04');
    expect([rand(), rand(), rand()]).toEqual([
      0.04706967202946544, 0.34169640066102147, 0.9861229374073446,
    ]);
  });

  it('hashes the parts joined with "|"', () => {
    expect(rngFor('a', 'b')()).toBe(rngFor('a|b')());
    expect(rngFor('a', 'b')()).not.toBe(rngFor('ab')());
  });

  it('is deterministic per parts and stays in [0, 1)', () => {
    const a = rngFor('seed', 'lunch-location', '2026-12-04');
    const b = rngFor('seed', 'lunch-location', '2026-12-04');
    const values = Array.from({ length: 1000 }, () => a());
    expect(Array.from({ length: 1000 }, () => b())).toEqual(values);
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(rngFor('seed', 'lunch-location', '2026-12-05')()).not.toBe(values[0]);
    expect(rngFor('other', 'lunch-location', '2026-12-04')()).not.toBe(values[0]);
  });

  it('spreads values evenly', () => {
    const rand = rngFor('spread');
    const buckets = new Array<number>(10).fill(0);
    for (let i = 0; i < 20_000; i++) {
      const bucket = Math.floor(rand() * 10);
      buckets[bucket] = (buckets[bucket] ?? 0) + 1;
    }
    for (const count of buckets) expect(count).toBeGreaterThan(1800);
  });
});

describe('randomIndex and pick', () => {
  it('maps [0, 1) onto [0, n) and clamps a bad 1', () => {
    expect(randomIndex(() => 0, 3)).toBe(0);
    expect(randomIndex(() => 0.999_999, 3)).toBe(2);
    expect(randomIndex(() => 1, 3)).toBe(2);
    expect(pick(['a', 'b', 'c'], () => 0.5)).toBe('b');
  });

  it('rejects an empty range', () => {
    expect(() => randomIndex(() => 0, 0)).toThrow(RangeError);
    expect(() => pick([], () => 0)).toThrow(RangeError);
  });
});

describe('shuffle', () => {
  const range = Array.from({ length: 50 }, (_, i) => i);

  it('returns a permutation and leaves the input alone', () => {
    const input = [...range];
    const result = shuffle(input, rngFor('shuffle'));
    expect(input).toEqual(range);
    expect([...result].sort((a, b) => a - b)).toEqual(range);
    expect(result).not.toEqual(range);
  });

  it('is deterministic per generator', () => {
    expect(shuffle(range, rngFor('x'))).toEqual(shuffle(range, rngFor('x')));
    expect(shuffle(range, rngFor('x'))).not.toEqual(shuffle(range, rngFor('y')));
  });

  it('puts every item first about equally often', () => {
    const firsts = new Array<number>(5).fill(0);
    for (let i = 0; i < 5000; i++) {
      const first = shuffle([0, 1, 2, 3, 4], rngFor('first', String(i)))[0] ?? 0;
      firsts[first] = (firsts[first] ?? 0) + 1;
    }
    for (const count of firsts) expect(count).toBeGreaterThan(850);
  });
});

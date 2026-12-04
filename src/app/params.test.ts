import { describe, expect, it } from 'vitest';
import { parseDebugParams } from './params';

describe('parseDebugParams', () => {
  it('ignores every parameter without debug=1', () => {
    expect(parseDebugParams('?at=2026-12-04T19:00&seed=ab')).toBeNull();
    expect(parseDebugParams('?debug=0&at=2026-12-04T19:00')).toBeNull();
  });

  it('reads the local time, the speed and the seed', () => {
    const params = parseDebugParams('?debug=1&at=2026-12-04T19:05&speed=60&seed=00AbCd');
    expect(params?.at).toEqual(new Date(2026, 11, 4, 19, 5));
    expect(params?.speed).toBe(60);
    expect(params?.seed).toBe('00abcd');
  });

  it('drops malformed or impossible values', () => {
    expect(parseDebugParams('?debug=1&at=2026-02-30T10:00&speed=-5&seed=xyz')).toEqual({
      at: null,
      speed: null,
      seed: null,
    });
    expect(parseDebugParams('?debug=1&at=2026-12-04 19:00&speed=abc')).toEqual({
      at: null,
      speed: null,
      seed: null,
    });
  });
});

import { describe, expect, it } from 'vitest';
import { createSyntheticScreenEvents, SYNTHETIC_EVENTS_KEY } from './web-screen-events';

function memoryStore(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

describe('synthetic screen events (web preview)', () => {
  it('returns injected events in [from, to), sorted, and drops invalid ones', async () => {
    const port = createSyntheticScreenEvents(null);
    port.inject?.([
      { type: 'screen-off', at: 300 },
      { type: 'unlock', at: 100 },
      { type: 'bogus' as 'lock', at: 150 },
      { type: 'lock', at: Number.NaN },
    ]);
    port.inject?.([{ type: 'screen-on', at: 200 }]);
    expect(await port.query(100, 300)).toEqual([
      { type: 'unlock', at: 100 },
      { type: 'screen-on', at: 200 },
    ]);
    expect(await port.status()).toEqual({ supported: true, granted: true });
    expect(await port.consumeForegroundScreenOffs()).toEqual([]);
  });

  it('keeps injected events across reloads until cleared', async () => {
    const store = memoryStore();
    createSyntheticScreenEvents(store).inject?.([{ type: 'unlock', at: 5 }]);
    const reloaded = createSyntheticScreenEvents(store);
    expect(await reloaded.query(0, 10)).toEqual([{ type: 'unlock', at: 5 }]);
    reloaded.clear?.();
    expect(store.getItem(SYNTHETIC_EVENTS_KEY)).toBeNull();
    expect(await createSyntheticScreenEvents(store).query(0, 10)).toEqual([]);
  });
});

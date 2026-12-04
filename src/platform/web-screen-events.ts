/**
 * Synthetic screen-event source of the web preview (ARCHITECTURE §7.5). Nothing is recorded by itself:
 * the debug panel injects events, which persist in sessionStorage so a reload keeps them.
 */
import type { ScreenEvent, ScreenEventsPort } from '../contracts';
import { SCREEN_EVENT_TYPES } from '../contracts';

export const SYNTHETIC_EVENTS_KEY = 'sr:synthetic-screen-events';

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const TYPES: readonly string[] = SCREEN_EVENT_TYPES;

function isScreenEvent(value: unknown): value is ScreenEvent {
  if (typeof value !== 'object' || value === null) return false;
  const { type, at } = value as Partial<ScreenEvent>;
  return typeof type === 'string' && TYPES.includes(type) && Number.isFinite(at);
}

function defaultStore(): KeyValueStore | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function createSyntheticScreenEvents(
  store: KeyValueStore | null = defaultStore(),
): ScreenEventsPort {
  let events: ScreenEvent[] = [];
  try {
    const parsed: unknown = JSON.parse(store?.getItem(SYNTHETIC_EVENTS_KEY) ?? '[]');
    if (Array.isArray(parsed)) events = parsed.filter(isScreenEvent);
  } catch {
    events = [];
  }
  const save = (): void => {
    try {
      if (events.length === 0) store?.removeItem(SYNTHETIC_EVENTS_KEY);
      else store?.setItem(SYNTHETIC_EVENTS_KEY, JSON.stringify(events));
    } catch {
      // Blocked storage: the events stay in memory for this page.
    }
  };

  return {
    // The preview needs no permission: it only sees what the debug panel injected.
    status: () => Promise.resolve({ supported: true, granted: true }),
    openSettings: () => Promise.resolve(),
    query: (fromMs, toMs) =>
      Promise.resolve(events.filter((event) => event.at >= fromMs && event.at < toMs)),
    consumeForegroundScreenOffs: () => Promise.resolve([]),
    inject(next) {
      const valid = next.filter(isScreenEvent).map(({ type, at }) => ({ type, at }));
      events = [...events, ...valid].sort((a, b) => a.at - b.at);
      save();
    },
    clear() {
      events = [];
      save();
    },
  };
}

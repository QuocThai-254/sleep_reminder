/**
 * Web notifier for the local preview (ARCHITECTURE §5.1, §6). Due plan items and `showNow` dispatch
 * `sr:notify` (main.ts shows the toast) and, when the user allowed it, a system notification through
 * the service worker in public/sw.js.
 */
import type {
  NotifierPort,
  NotifyEventDetail,
  PermissionState,
  PlannedNotification,
} from '../contracts';
import { NOTIFY_EVENT } from '../contracts';

/** sessionStorage key: ids already shown and the last check, so a reload neither repeats nor skips. */
export const WEB_NOTIFIER_STATE_KEY = 'sr:web-notifier';
/** Items due this recently still fire when the page opens. */
export const GRACE_MS = 60_000;
/** Longest stretch replayed after a pause or a forward time jump. */
export const MAX_CATCH_UP_MS = 24 * 3_600_000;
const MAX_REMEMBERED = 64;

interface SavedState {
  shown: number[];
  lastCheck: number | null;
}

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

export interface WebNotifierOptions {
  /** Where the state survives reloads; `null` keeps it in memory. Default: `sessionStorage`. */
  store?: KeyValueStore | null;
  /** Shows a system notification. Default: the service worker registration of public/sw.js. */
  showSystemNotification?: (title: string, body: string, tag: string) => Promise<void>;
}

export function browserPermission(): PermissionState {
  if (typeof Notification === 'undefined') return 'denied';
  return Notification.permission === 'default' ? 'prompt' : Notification.permission;
}

async function showThroughServiceWorker(title: string, body: string, tag: string): Promise<void> {
  if (browserPermission() !== 'granted') return;
  try {
    if ('serviceWorker' in navigator) {
      // Android Chrome shows notifications only through a service worker.
      await navigator.serviceWorker.register('./sw.js');
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(title, { body, tag });
      return;
    }
    new Notification(title, { body, tag });
  } catch (error) {
    console.warn('Sleep Reminder: browser notification failed.', error);
  }
}

function defaultStore(): KeyValueStore | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null; // Blocked storage (privacy settings).
  }
}

function readState(store: KeyValueStore | null): SavedState {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(WEB_NOTIFIER_STATE_KEY) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return { shown: [], lastCheck: null };
    const { shown, lastCheck } = parsed as Partial<SavedState>;
    return {
      shown: Array.isArray(shown) ? shown.filter((id) => Number.isInteger(id)) : [],
      lastCheck: typeof lastCheck === 'number' && Number.isFinite(lastCheck) ? lastCheck : null,
    };
  } catch {
    return { shown: [], lastCheck: null };
  }
}

export function createWebNotifier(options: WebNotifierOptions = {}): NotifierPort {
  const store = options.store === undefined ? defaultStore() : options.store;
  const showSystem = options.showSystemNotification ?? showThroughServiceWorker;
  const saved = readState(store);
  const shown = new Set<number>(saved.shown);
  let lastCheck = saved.lastCheck;
  let plan: readonly PlannedNotification[] = [];
  let synced = false;

  const save = (): void => {
    while (shown.size > MAX_REMEMBERED) shown.delete(shown.values().next().value as number);
    try {
      store?.setItem(WEB_NOTIFIER_STATE_KEY, JSON.stringify({ shown: [...shown], lastCheck }));
    } catch {
      // Full or blocked storage: the in-memory state still prevents repeats in this page.
    }
  };

  const notify = (detail: NotifyEventDetail, tag: string): void => {
    window.dispatchEvent(new CustomEvent(NOTIFY_EVENT, { detail }));
    void showSystem(detail.title, detail.body, tag);
  };

  return {
    kind: 'web',
    permission: () => Promise.resolve(browserPermission()),
    async requestPermission() {
      if (typeof Notification === 'undefined') return 'denied';
      try {
        await Notification.requestPermission();
      } catch (error) {
        console.warn('Sleep Reminder: notification permission request failed.', error);
      }
      return browserPermission();
    },
    exactAlarms: () => Promise.resolve('not-needed'),
    sync(next) {
      const before = new Set(plan.map((item) => item.id));
      const after = new Set(next.map((item) => item.id));
      plan = [...next];
      synced = true;
      return Promise.resolve({
        scheduled: [...after].filter((id) => !before.has(id)).length,
        cancelled: [...before].filter((id) => !after.has(id)).length,
      });
    },
    showNow(n) {
      notify({ title: n.title, body: n.body, category: n.category }, `sr-now-${n.category}`);
      return Promise.resolve();
    },
    /**
     * Fires every item due in (last check, now], so fast clocks (×60, ×600) never skip one. The window
     * always covers the last minute (page just opened, plan just changed, clock moved back) and never
     * reaches back more than a day (a far time jump does not flood the screen).
     */
    checkDue(now) {
      if (!synced) return; // Wait for the first plan so the opening window is not used up empty.
      const nowMs = now.getTime();
      const recent = nowMs - GRACE_MS;
      const from =
        lastCheck === null
          ? recent
          : Math.max(nowMs - MAX_CATCH_UP_MS, Math.min(lastCheck, recent));
      lastCheck = nowMs;
      const due = plan
        .filter((item) => {
          const at = item.at.getTime();
          return at > from && at <= nowMs && !shown.has(item.id);
        })
        .sort((a, b) => a.at.getTime() - b.at.getTime());
      for (const item of due) shown.add(item.id);
      save();
      for (const item of due) {
        notify({ title: item.title, body: item.body, category: item.category }, `sr-${item.id}`);
      }
    },
  };
}

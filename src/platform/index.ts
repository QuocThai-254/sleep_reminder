/**
 * STUB written by session 01; owner: session 05 (T40, T41, T43, T44).
 * Web adapters only: in-memory storage (IndexedDB comes with T40), a notifier that dispatches `sr:notify`
 * for the toast plus a browser notification when permitted, and a fake screen-event source that the
 * debug panel can fill. The Android platform arrives with T43.
 */
import type {
  Clock,
  DayKey,
  NotifierPort,
  NotifyEventDetail,
  PermissionState,
  Platform,
  PlannedNotification,
  ScreenEvent,
  ScreenEventsPort,
  SettingValues,
  SleepLogEntry,
  StoragePort,
} from '../contracts';
import { NOTIFY_EVENT } from '../contracts';

function createMemoryStorage(): StoragePort {
  let settings: Partial<SettingValues> = {};
  const entries = new Map<DayKey, SleepLogEntry>();
  let candidates: { night: DayKey; at: number }[] = [];
  return {
    getSetting(key) {
      return Promise.resolve(settings[key]);
    },
    setSetting(key, value) {
      settings[key] = value;
      return Promise.resolve();
    },
    addSleepEntryIfAbsent(entry) {
      if (entries.has(entry.night)) return Promise.resolve(false);
      entries.set(entry.night, { ...entry });
      return Promise.resolve(true);
    },
    listSleepEntries() {
      const list = [...entries.values()].sort((a, b) => b.night.localeCompare(a.night));
      return Promise.resolve(list.map((entry) => ({ ...entry })));
    },
    clearSleepEntries() {
      entries.clear();
      return Promise.resolve();
    },
    addSleepCandidate(candidate) {
      candidates.push({ ...candidate });
      return Promise.resolve();
    },
    takeSleepCandidates() {
      const taken = candidates;
      candidates = [];
      return Promise.resolve(taken);
    },
    clearAll() {
      settings = {};
      entries.clear();
      candidates = [];
      return Promise.resolve();
    },
  };
}

const SHOWN_KEY = 'sr:shown-notifications';
const DUE_WINDOW_MS = 60_000;

function browserPermission(): PermissionState {
  if (typeof Notification === 'undefined') return 'denied';
  return Notification.permission === 'default' ? 'prompt' : Notification.permission;
}

async function showBrowserNotification(title: string, body: string): Promise<void> {
  if (browserPermission() !== 'granted') return;
  try {
    if ('serviceWorker' in navigator) {
      // Android Chrome only shows notifications through a service worker (public/sw.js).
      await navigator.serviceWorker.register('./sw.js');
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(title, { body });
      return;
    }
    new Notification(title, { body });
  } catch (error) {
    console.warn('Browser notification failed', error);
  }
}

function createWebNotifier(): NotifierPort {
  let plan: readonly PlannedNotification[] = [];
  const shown = new Set<number>(readShown());

  function readShown(): number[] {
    try {
      const raw = sessionStorage.getItem(SHOWN_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((id): id is number => typeof id === 'number')
        : [];
    } catch {
      return [];
    }
  }

  function notify(detail: NotifyEventDetail): void {
    window.dispatchEvent(new CustomEvent(NOTIFY_EVENT, { detail }));
    void showBrowserNotification(detail.title, detail.body);
  }

  return {
    kind: 'web',
    permission: () => Promise.resolve(browserPermission()),
    async requestPermission() {
      if (typeof Notification === 'undefined') return 'denied';
      await Notification.requestPermission();
      return browserPermission();
    },
    exactAlarms: () => Promise.resolve('not-needed'),
    sync(next) {
      const before = new Set(plan.map((item) => item.id));
      const after = new Set(next.map((item) => item.id));
      plan = [...next];
      return Promise.resolve({
        scheduled: [...after].filter((id) => !before.has(id)).length,
        cancelled: [...before].filter((id) => !after.has(id)).length,
      });
    },
    showNow(n) {
      notify(n);
      return Promise.resolve();
    },
    checkDue(now) {
      for (const item of plan) {
        const age = now.getTime() - item.at.getTime();
        if (age < 0 || age >= DUE_WINDOW_MS || shown.has(item.id)) continue;
        shown.add(item.id);
        try {
          sessionStorage.setItem(SHOWN_KEY, JSON.stringify([...shown]));
        } catch {
          // Storage can be unavailable (private mode); the in-memory set still prevents repeats.
        }
        notify({ title: item.title, body: item.body, category: item.category });
      }
    },
  };
}

function createFakeScreenEvents(): ScreenEventsPort {
  let events: ScreenEvent[] = [];
  return {
    status: () => Promise.resolve({ supported: true, granted: true }),
    openSettings: () => Promise.resolve(),
    query: (fromMs, toMs) =>
      Promise.resolve(events.filter((event) => event.at >= fromMs && event.at < toMs)),
    consumeForegroundScreenOffs: () => Promise.resolve([]),
    inject(next) {
      events = [...events, ...next].sort((a, b) => a.at - b.at);
    },
    clear() {
      events = [];
    },
  };
}

/** The platform of this runtime. The stub always returns the web platform. */
export function createPlatform(): Promise<Platform> {
  return Promise.resolve({
    kind: 'web',
    storage: createMemoryStorage(),
    notifier: createWebNotifier(),
    screenEvents: createFakeScreenEvents(),
    haptics() {
      if (typeof navigator.vibrate === 'function') navigator.vibrate(10);
    },
  });
}

/** Adds diary entries for recent nights. The stub adds nothing until T42/T44. */
export function runSleepDiary(_deps: {
  platform: Platform;
  clock: Clock;
}): Promise<{ added: number }> {
  return Promise.resolve({ added: 0 });
}

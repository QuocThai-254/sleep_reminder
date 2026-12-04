import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  NotificationCategory,
  NotifierPort,
  PermissionState,
  Platform,
  PlannedNotification,
  ScreenEventsPort,
  SettingValues,
  SleepLogEntry,
  StoragePort,
} from '../../contracts';
import { NOTIFICATION_CATEGORIES, SETTINGS_CHANGED_EVENT } from '../../contracts';
import { MESSAGES, NOTIFICATION_TITLES } from '../../content';
import { getLocale, setLocale } from '../../i18n';
import { mountSettings, page } from './index';

function fakeStorage(initial: Partial<SettingValues> = {}): StoragePort {
  const settings: Partial<SettingValues> = { ...initial };
  let entries: SleepLogEntry[] = [];
  return {
    getSetting: (key) => Promise.resolve(settings[key]),
    setSetting(key, value) {
      settings[key] = value;
      return Promise.resolve();
    },
    addSleepEntryIfAbsent(entry) {
      if (entries.some((e) => e.night === entry.night)) return Promise.resolve(false);
      entries.push(entry);
      return Promise.resolve(true);
    },
    listSleepEntries: () =>
      Promise.resolve([...entries].sort((a, b) => b.night.localeCompare(a.night))),
    clearSleepEntries() {
      entries = [];
      return Promise.resolve();
    },
    addSleepCandidate: () => Promise.resolve(),
    takeSleepCandidates: () => Promise.resolve([]),
    clearAll: () => Promise.resolve(),
  };
}

type ExactState = 'granted' | 'denied' | 'not-needed';

function fakeNotifier(
  kind: 'web' | 'android',
  state: Partial<{ permission: PermissionState; exact: ExactState }> = {},
) {
  const mocks = {
    permission: vi.fn(() => Promise.resolve(state.permission ?? 'granted')),
    requestPermission: vi.fn(() => Promise.resolve<PermissionState>('granted')),
    exactAlarms: vi.fn(() =>
      Promise.resolve<ExactState>(state.exact ?? (kind === 'web' ? 'not-needed' : 'granted')),
    ),
    sync: vi.fn((_plan: readonly PlannedNotification[]) =>
      Promise.resolve({ scheduled: 0, cancelled: 0 }),
    ),
    showNow: vi.fn((_n: { title: string; body: string; category: NotificationCategory }) =>
      Promise.resolve(),
    ),
  };
  const port: NotifierPort = { kind, ...mocks };
  return { port, mocks };
}

function fakeScreenEvents(status = { supported: true, granted: true }) {
  return {
    status: vi.fn(() => Promise.resolve(status)),
    openSettings: vi.fn(() => Promise.resolve()),
    query: vi.fn(() => Promise.resolve([])),
    consumeForegroundScreenOffs: vi.fn(() => Promise.resolve([])),
  } satisfies ScreenEventsPort;
}

const clock = { now: () => new Date(2026, 11, 4, 9, 0), onJump: () => () => undefined };
const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  setLocale('en');
  document.body.replaceChildren();
});

function setup(
  options: {
    kind?: 'web' | 'android';
    settings?: Partial<SettingValues>;
    permission?: PermissionState;
    exact?: ExactState;
    usage?: { supported: boolean; granted: boolean };
  } = {},
) {
  const kind = options.kind ?? 'web';
  const storage = fakeStorage({ installSeed: 'abc123', ...options.settings });
  const { port: notifier, mocks } = fakeNotifier(kind, {
    permission: options.permission,
    exact: options.exact,
  });
  const screenEvents = fakeScreenEvents(options.usage);
  const platform: Platform = { kind, storage, notifier, screenEvents, haptics: () => undefined };
  const host = document.createElement('div');
  document.body.append(host);
  const settings = mountSettings(host, { platform, clock });
  cleanups.push(() => settings.destroy());
  const q = <T extends Element = HTMLElement>(testId: string): T => {
    const node = host.querySelector<T>(`[data-testid="${testId}"]`);
    if (!node) throw new Error(`missing ${testId}`);
    return node;
  };
  return { host, settings, storage, notifier: mocks, screenEvents, q };
}

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function claim(handler?: (key: string) => void): void {
  const listener = (event: Event): void => {
    event.preventDefault();
    handler?.((event as CustomEvent<{ key: string }>).detail.key);
  };
  window.addEventListener(SETTINGS_CHANGED_EVENT, listener);
  cleanups.push(() => window.removeEventListener(SETTINGS_CHANGED_EVENT, listener));
}

describe('settings', () => {
  it('names each language in itself and marks the active one', async () => {
    const { settings, q, host } = setup();
    settings.open();
    await settle();
    expect(host.querySelector('#sr-set-language')?.textContent).toBe('Language · Ngôn ngữ');
    const en = q<HTMLInputElement>('language-en');
    const vi = q<HTMLInputElement>('language-vi');
    expect(en.closest('[role="radiogroup"]')?.getAttribute('aria-labelledby')).toBe(
      'sr-set-language',
    );
    expect([en.closest('label')?.lang, en.closest('label')?.textContent]).toEqual([
      'en',
      'English',
    ]);
    expect([vi.closest('label')?.lang, vi.closest('label')?.textContent]).toEqual([
      'vi',
      'Tiếng Việt',
    ]);
    expect([en.checked, vi.checked]).toEqual([true, false]);
  });

  it('saves the language and leaves the switch to main.ts when it claims the change', async () => {
    const keys: string[] = [];
    claim((key) => keys.push(key));
    const { settings, q, storage } = setup();
    settings.open();
    await settle();
    q<HTMLInputElement>('language-vi').click();
    await settle();
    expect(await storage.getSetting('language')).toBe('vi');
    expect(keys).toEqual(['language']);
    expect(getLocale()).toBe('en');
  });

  it('switches the UI language itself when main.ts does not claim the change', async () => {
    const { settings, q, host, storage } = setup({ permission: 'granted' });
    settings.open();
    await settle();
    q<HTMLInputElement>('language-vi').click();
    await settle();
    expect(await storage.getSetting('language')).toBe('vi');
    expect(getLocale()).toBe('vi');
    expect(q('settings').getAttribute('aria-label')).toBe('Cài đặt');
    expect(q('settings').lang).toBe('vi');
    expect(q<HTMLInputElement>('language-vi').checked).toBe(true);
    expect(host.querySelector('#sr-set-language')?.textContent).toBe('Language · Ngôn ngữ');
    expect(q('test-notification').textContent).toBe('Gửi thử một thông báo');
    expect(q('notification-status').textContent).toBe(
      'Thông báo của trình duyệt đang bật; lời nhắc cũng hiện ngay trong app.',
    );
    expect(q('usage-status').textContent).toBe('Không cần trong bản xem trước');
  });

  it('stops following the UI language when destroyed', () => {
    const { settings, q } = setup();
    const testButton = q('test-notification');
    settings.destroy();
    setLocale('vi');
    expect(testButton.textContent).toBe('Send a test notification');
  });

  it('shows the stored reminder switches when opened', async () => {
    const { settings, q } = setup({
      settings: { notificationPrefs: { morning: true, lunch: false, afternoon: true } },
    });
    settings.open();
    await settle();
    expect(q('settings').hidden).toBe(false);
    expect(q<HTMLInputElement>('notify-morning').checked).toBe(true);
    expect(q<HTMLInputElement>('notify-lunch').checked).toBe(false);
    expect(q<HTMLInputElement>('notify-afternoon').getAttribute('role')).toBe('switch');
    expect(q('app-version').textContent).toMatch(/^v\d+\.\d+\.\d+/);
  });

  it('shows a switch missing from older saved prefs as on', async () => {
    const { settings, q } = setup({
      settings: {
        notificationPrefs: { lunch: false } as unknown as SettingValues['notificationPrefs'],
      },
    });
    settings.open();
    await settle();
    expect(q<HTMLInputElement>('notify-morning').checked).toBe(true);
    expect(q<HTMLInputElement>('notify-lunch').checked).toBe(false);
    expect(q<HTMLInputElement>('notify-afternoon').checked).toBe(true);
  });

  it('turning a category off saves it and resyncs the plan when main.ts does not claim the change', async () => {
    const { settings, q, storage, notifier } = setup();
    settings.open();
    await settle();
    const lunch = q<HTMLInputElement>('notify-lunch');
    lunch.checked = false;
    lunch.dispatchEvent(new Event('change'));
    await settle();
    expect(await storage.getSetting('notificationPrefs')).toEqual({
      morning: true,
      lunch: false,
      afternoon: true,
    });
    expect(notifier.sync).toHaveBeenCalledTimes(1);
    const plan = notifier.sync.mock.calls[0]?.[0] ?? [];
    expect(plan.length).toBeGreaterThan(0);
    expect(plan.some((item) => item.category === 'lunch')).toBe(false);
  });

  it('leaves the resync to main.ts when it claims the change', async () => {
    const keys: string[] = [];
    claim((key) => keys.push(key));
    const { settings, q, notifier } = setup();
    settings.open();
    await settle();
    const morning = q<HTMLInputElement>('notify-morning');
    morning.checked = false;
    morning.dispatchEvent(new Event('change'));
    await settle();
    expect(keys).toEqual(['notificationPrefs']);
    expect(notifier.sync).not.toHaveBeenCalled();
  });

  it('sends a test notification with a message of each category in turn', async () => {
    const { settings, q, notifier } = setup();
    settings.open();
    await settle();
    for (let i = 0; i < NOTIFICATION_CATEGORIES.length; i++) q('test-notification').click();
    await settle();
    const calls = notifier.showNow.mock.calls.map(
      (call) => call[0] as { title: string; body: string; category: 'morning' },
    );
    expect(calls.map((c) => c.category)).toEqual([...NOTIFICATION_CATEGORIES]);
    for (const call of calls) {
      expect(call.title).toBe(NOTIFICATION_TITLES[call.category]);
      expect(MESSAGES[call.category]).toContain(call.body);
    }
  });

  it('offers to allow notifications while the permission was not asked yet', async () => {
    const { settings, q, notifier } = setup({ permission: 'prompt' });
    settings.open();
    await settle();
    expect(q('notification-status').dataset.state).toBe('prompt');
    expect(q('notification-allow').hidden).toBe(false);
    q('notification-allow').click();
    await settle();
    expect(notifier.requestPermission).toHaveBeenCalledTimes(1);
  });

  it('on Android shows the exact-alarm warning and the usage-access state', async () => {
    const { settings, q, screenEvents } = setup({
      kind: 'android',
      exact: 'denied',
      usage: { supported: true, granted: false },
    });
    settings.open();
    await settle();
    expect(q('exact-alarm-warning').hidden).toBe(false);
    expect(q('usage-status').dataset.state).toBe('off');
    expect(q('usage-access').hidden).toBe(false);
    q('usage-access').click();
    expect(screenEvents.openSettings).toHaveBeenCalledTimes(1);
  });

  it('in the web preview needs no usage access', async () => {
    const { settings, q } = setup();
    settings.open();
    await settle();
    expect(q('usage-status').dataset.state).toBe('preview');
    expect(q('usage-access').hidden).toBe(true);
    expect(q('exact-alarm-warning').hidden).toBe(true);
  });

  it('reset outfit clears the override; reloads only when main.ts does not claim it', async () => {
    const reload = vi.fn();
    const original = page.reload;
    page.reload = reload;
    cleanups.push(() => {
      page.reload = original;
    });
    const unclaimed = setup({
      settings: { outfitOverride: { outfit: 'chef', until: '2026-12-04T06:00:00.000Z' } },
    });
    unclaimed.q('reset-outfit').click();
    await settle();
    expect(await unclaimed.storage.getSetting('outfitOverride')).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);

    claim();
    const claimed = setup();
    claimed.q('reset-outfit').click();
    await settle();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('opens the sleep diary from settings', async () => {
    const { settings, q } = setup();
    settings.open();
    await settle();
    q('open-diary').click();
    await settle();
    expect(q('settings').hidden).toBe(true);
    expect(q('diary').hidden).toBe(false);
  });
});

import type { LocalNotificationSchema } from '@capacitor/local-notifications';
import { describe, expect, it, vi } from 'vitest';
import type { PlannedNotification } from '../../contracts';
import type { LocalNotificationsApi } from './notifier';
import {
  createAndroidNotifier,
  MIN_LEAD_MS,
  REMINDER_CHANNEL,
  SMALL_ICON,
  TEST_NOTIFICATION_ID,
} from './notifier';
import { createAndroidScreenEvents } from './screen-events';

const NOW = new Date(2026, 11, 4, 12, 0).getTime();

function item(day: number, slot: 1 | 2 | 3 | 4, hours: number, body = `body ${day}-${slot}`) {
  const at = new Date(2026, 11, day, hours, 0);
  return {
    id: 20261200 * 10 + day * 10 + slot,
    category: slot === 1 ? 'morning' : slot === 2 ? 'lunch' : 'afternoon',
    slot,
    dayKey: `2026-12-${String(day).padStart(2, '0')}`,
    at,
    title: `title ${slot}`,
    body,
  } satisfies PlannedNotification;
}

const PLAN = [item(4, 1, 8), item(4, 2, 11), item(4, 3, 14), item(4, 4, 16), item(5, 1, 8), item(5, 2, 11)];

/** In-memory stand-in for the plugin; pending items come back JSON-serialised like over the bridge. */
function fakePlugin(state: { display?: string; exact?: string } = {}) {
  const alarms = new Map<number, LocalNotificationSchema>();
  const shown: LocalNotificationSchema[] = [];
  const perms = { display: state.display ?? 'granted', exact: state.exact ?? 'granted' };
  const plugin = {
    checkPermissions: vi.fn(() => Promise.resolve({ display: perms.display })),
    requestPermissions: vi.fn(() => {
      perms.display = 'granted';
      return Promise.resolve({ display: perms.display });
    }),
    checkExactNotificationSetting: vi.fn(() => Promise.resolve({ exact_alarm: perms.exact })),
    createChannel: vi.fn(() => Promise.resolve()),
    getAll: vi.fn(() =>
      Promise.resolve({
        notifications: [...alarms.values()].map(
          (n) => JSON.parse(JSON.stringify(n)) as LocalNotificationSchema,
        ),
      }),
    ),
    cancel: vi.fn(({ notifications }: { notifications: { id: number }[] }) => {
      for (const { id } of notifications) alarms.delete(id);
      return Promise.resolve();
    }),
    schedule: vi.fn(({ notifications }: { notifications: LocalNotificationSchema[] }) => {
      for (const n of notifications) {
        if (n.schedule) alarms.set(n.id, n);
        else shown.push(n);
      }
      return Promise.resolve({ notifications: notifications.map((n) => ({ id: n.id })) });
    }),
  };
  return { plugin: plugin as unknown as LocalNotificationsApi & typeof plugin, alarms, shown, perms };
}

describe('android notifier', () => {
  it('schedules future plan items as exact allow-while-idle alarms on the reminders channel', async () => {
    const { plugin, alarms } = fakePlugin();
    const notifier = createAndroidNotifier({ plugin, now: () => NOW });
    expect(await notifier.sync(PLAN)).toEqual({ scheduled: 4, cancelled: 0 });
    expect(plugin.createChannel).toHaveBeenCalledWith(REMINDER_CHANNEL);
    expect(REMINDER_CHANNEL).toMatchObject({ id: 'reminders', importance: 4 });
    expect([...alarms.keys()].sort()).toEqual([202612043, 202612044, 202612051, 202612052]);
    expect(alarms.get(202612043)).toMatchObject({
      title: 'title 3',
      body: 'body 4-3',
      largeBody: 'body 4-3',
      channelId: 'reminders',
      smallIcon: SMALL_ICON,
      schedule: { at: new Date(2026, 11, 4, 14, 0), allowWhileIdle: true },
      isExactNotification: true,
      extra: { v: 1, category: 'afternoon', dayKey: '2026-12-04', at: new Date(2026, 11, 4, 14, 0).getTime() },
    });
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
  });

  it('is idempotent and only replaces what changed', async () => {
    const { plugin, alarms } = fakePlugin();
    const notifier = createAndroidNotifier({ plugin, now: () => NOW });
    await notifier.sync(PLAN);
    plugin.schedule.mockClear();
    expect(await notifier.sync(PLAN)).toEqual({ scheduled: 0, cancelled: 0 });
    expect(plugin.schedule).not.toHaveBeenCalled();
    expect(plugin.cancel).not.toHaveBeenCalled();

    const changed = PLAN.filter((p) => p.id !== 202612052).map((p) =>
      p.id === 202612044 ? item(4, 4, 17, 'new text') : p,
    );
    expect(await notifier.sync(changed)).toEqual({ scheduled: 1, cancelled: 2 });
    expect(alarms.get(202612044)?.body).toBe('new text');
    expect(alarms.has(202612052)).toBe(false);
    expect(plugin.createChannel).toHaveBeenCalledTimes(1);
  });

  it('skips items due within the lead time (the plugin would fire them at once)', async () => {
    const { plugin, alarms } = fakePlugin();
    const soon = { ...item(4, 3, 12), at: new Date(NOW + MIN_LEAD_MS - 1) };
    await createAndroidNotifier({ plugin, now: () => NOW }).sync([soon]);
    expect(alarms.size).toBe(0);
  });

  it('names the channel in the UI language: same id and importance, alarms untouched', async () => {
    const { plugin, alarms } = fakePlugin();
    const notifier = createAndroidNotifier({ plugin, now: () => NOW });
    await notifier.sync(PLAN);
    const scheduled = [...alarms.keys()];
    plugin.schedule.mockClear();
    const vi = { name: 'Lời nhắc', description: 'Nhắc buổi sáng, buổi trưa và buổi chiều' };
    await notifier.setChannelText?.(vi);
    expect(plugin.createChannel).toHaveBeenLastCalledWith({ ...REMINDER_CHANNEL, ...vi });
    expect(plugin.cancel).not.toHaveBeenCalled();
    expect(plugin.schedule).not.toHaveBeenCalled();
    expect([...alarms.keys()]).toEqual(scheduled);
    // The same text again and a later sync create nothing more.
    await notifier.setChannelText?.(vi);
    await notifier.sync(PLAN);
    expect(plugin.createChannel).toHaveBeenCalledTimes(2);
  });

  it('creates the channel with the latest text after a failed rename', async () => {
    const { plugin } = fakePlugin();
    const notifier = createAndroidNotifier({ plugin, now: () => NOW });
    plugin.createChannel.mockImplementationOnce(() => Promise.reject(new Error('busy')));
    const vi = { name: 'Lời nhắc', description: 'Nhắc buổi sáng, buổi trưa và buổi chiều' };
    await expect(notifier.setChannelText?.(vi)).rejects.toThrow('busy');
    await notifier.sync(PLAN);
    expect(plugin.createChannel).toHaveBeenCalledTimes(2);
    expect(plugin.createChannel).toHaveBeenLastCalledWith({ ...REMINDER_CHANNEL, ...vi });
  });

  it('schedules without a channel on Android 7, which has none', async () => {
    const { plugin, alarms } = fakePlugin();
    plugin.createChannel.mockImplementation(() =>
      Promise.reject(Object.assign(new Error('not available'), { code: 'UNAVAILABLE' })),
    );
    const notifier = createAndroidNotifier({ plugin, now: () => NOW });
    await expect(
      notifier.setChannelText?.({ name: 'Lời nhắc', description: 'Nhắc' }),
    ).resolves.toBeUndefined();
    expect(await notifier.sync(PLAN)).toEqual({ scheduled: 4, cancelled: 0 });
    expect(alarms.size).toBe(4);
  });

  it('never cancels an alarm that is about to fire or just past due', async () => {
    const { plugin, alarms } = fakePlugin();
    let now = NOW;
    const notifier = createAndroidNotifier({ plugin, now: () => now });
    await notifier.sync(PLAN);
    // 14:00 is due but the system has not delivered it yet.
    now = new Date(2026, 11, 4, 14, 0, 5).getTime();
    expect(await notifier.sync(PLAN)).toEqual({ scheduled: 0, cancelled: 0 });
    // 16:00 fires in 5 s; even a plan without it leaves it alone.
    now = new Date(2026, 11, 4, 15, 59, 55).getTime();
    await notifier.sync(PLAN.filter((p) => p.id !== 202612044));
    expect(plugin.cancel).not.toHaveBeenCalled();
    expect(alarms.has(202612043)).toBe(true);
    expect(alarms.has(202612044)).toBe(true);
  });

  it('never prompts from sync; schedules the last plan once the permission is granted', async () => {
    const { plugin, alarms, perms } = fakePlugin({ display: 'prompt' });
    let resume: (() => void) | undefined;
    const notifier = createAndroidNotifier({
      plugin,
      now: () => NOW,
      onResume: (listener) => {
        resume = listener;
      },
    });
    expect(await notifier.permission()).toBe('prompt');
    expect(await notifier.sync(PLAN)).toEqual({ scheduled: 0, cancelled: 0 });
    expect(plugin.schedule).not.toHaveBeenCalled();
    expect(plugin.requestPermissions).not.toHaveBeenCalled();

    expect(await notifier.requestPermission()).toBe('granted');
    expect(alarms.size).toBe(4);

    // Same when she allows notifications in the system settings and comes back.
    const second = fakePlugin({ display: 'denied' });
    let onResume: (() => void) | undefined;
    const other = createAndroidNotifier({
      plugin: second.plugin,
      now: () => NOW,
      onResume: (listener) => {
        onResume = listener;
      },
    });
    await other.sync(PLAN);
    second.perms.display = 'granted';
    onResume?.();
    await vi.waitFor(() => expect(second.alarms.size).toBe(4));
    expect(resume).toBeTypeOf('function');
    expect(perms.display).toBe('granted');
  });

  it('falls back to inexact alarms without exact-alarm access and upgrades them later', async () => {
    const { plugin, alarms, perms } = fakePlugin({ exact: 'denied' });
    const notifier = createAndroidNotifier({ plugin, now: () => NOW });
    expect(await notifier.exactAlarms()).toBe('denied');
    await notifier.sync(PLAN);
    expect(alarms.get(202612043)?.isExactNotification).toBe(false);
    perms.exact = 'granted';
    expect(await notifier.sync(PLAN)).toEqual({ scheduled: 4, cancelled: 4 });
    expect(alarms.get(202612043)?.isExactNotification).toBe(true);
  });

  it('serialises overlapping syncs so the last plan wins', async () => {
    const { plugin, alarms } = fakePlugin();
    const notifier = createAndroidNotifier({ plugin, now: () => NOW });
    const first = notifier.sync(PLAN);
    const second = notifier.sync(PLAN.slice(0, 3));
    await Promise.all([first, second]);
    expect([...alarms.keys()]).toEqual([202612043]);
  });

  it('showNow shows the test notification immediately', async () => {
    const { plugin, shown } = fakePlugin();
    await createAndroidNotifier({ plugin, now: () => NOW }).showNow({
      title: 'T',
      body: 'B',
      category: 'morning',
    });
    expect(shown).toEqual([
      expect.objectContaining({ id: TEST_NOTIFICATION_ID, title: 'T', body: 'B', largeBody: 'B', channelId: 'reminders' }),
    ]);
  });

  it('maps prompt-with-rationale to prompt', async () => {
    const { plugin } = fakePlugin({ display: 'prompt-with-rationale' });
    expect(await createAndroidNotifier({ plugin, now: () => NOW }).permission()).toBe('prompt');
  });
});

describe('android screen events', () => {
  it('maps the six usage-event codes, drops anything else and sorts', async () => {
    const native = {
      status: vi.fn(() => Promise.resolve({ supported: true, granted: false })),
      openSettings: vi.fn(() => Promise.resolve()),
      query: vi.fn(() =>
        Promise.resolve({
          events: [
            { type: 16, at: 30 },
            { type: 15, at: 10 },
            { type: 18, at: 20 },
            { type: 1, at: 15 },
            { type: 17, at: 31 },
            { type: 26, at: 40 },
            { type: 27, at: 50 },
          ],
        }),
      ),
      consumeForegroundScreenOffs: vi.fn(() => Promise.resolve({ marks: [5, Number.NaN] })),
    };
    const port = createAndroidScreenEvents(native);
    expect(await port.query(0, 100)).toEqual([
      { type: 'screen-on', at: 10 },
      { type: 'unlock', at: 20 },
      { type: 'screen-off', at: 30 },
      { type: 'lock', at: 31 },
      { type: 'shutdown', at: 40 },
      { type: 'startup', at: 50 },
    ]);
    expect(native.query).toHaveBeenCalledWith({ from: 0, to: 100 });
    expect(await port.consumeForegroundScreenOffs()).toEqual([5]);
    expect(await port.status()).toEqual({ supported: true, granted: false });
  });
});

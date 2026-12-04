/**
 * Android notifier over @capacitor/local-notifications (ARCHITECTURE §6, PROJECT AC2.4–AC2.6): one exact,
 * allow-while-idle alarm per planned item on channel `reminders`; the plugin restores them after a
 * reboot. `sync` is idempotent and never prompts by itself.
 */
import type {
  Channel,
  LocalNotificationSchema,
  LocalNotificationsPlugin,
} from '@capacitor/local-notifications';
import type {
  NotificationCategory,
  NotifierPort,
  PermissionState,
  PlannedNotification,
} from '../../contracts';

export const REMINDER_CHANNEL: Channel = {
  id: 'reminders',
  name: 'Reminders',
  description: 'Morning, lunch and afternoon reminders',
  importance: 4,
  visibility: 1,
  vibration: true,
};
/** Status-bar icon: android/app/src/main/res/drawable/ic_stat_sleep_reminder.xml. */
export const SMALL_ICON = 'ic_stat_sleep_reminder';
/** --sr-pink-600 (accent-strong): tints the status-bar icon and app name in the notification. */
export const ICON_COLOR = '#D9688B';
/** Id of "Send a test notification"; plan ids are `YYYYMMDD * 10 + slot`, far above it. */
export const TEST_NOTIFICATION_ID = 1;
/** Items due sooner are skipped: the plugin fires an `at` in the past at once. */
export const MIN_LEAD_MS = 10_000;

export type LocalNotificationsApi = Pick<
  LocalNotificationsPlugin,
  | 'checkPermissions'
  | 'requestPermissions'
  | 'checkExactNotificationSetting'
  | 'createChannel'
  | 'getAll'
  | 'cancel'
  | 'schedule'
>;

export interface AndroidNotifierDeps {
  plugin: LocalNotificationsApi;
  /** Epoch ms of the device clock (no time travel on Android). */
  now(): number;
  /** Subscribes to app resume, to schedule once notifications were allowed in system settings. */
  onResume?(listener: () => void): void;
}

/** Stored with each alarm so `sync` can compare without parsing the plugin's dates. */
interface ReminderExtra {
  v: 1;
  category: NotificationCategory;
  dayKey: string;
  at: number;
}

function toPermission(state: string): PermissionState {
  if (state === 'granted') return 'granted';
  return state === 'denied' ? 'denied' : 'prompt';
}

/** The plugin's answer where a call has no meaning on this Android version (`call.unavailable()`). */
const isUnavailable = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'UNAVAILABLE';

function toSchema(item: PlannedNotification, exact: boolean): LocalNotificationSchema {
  const extra: ReminderExtra = {
    v: 1,
    category: item.category,
    dayKey: item.dayKey,
    at: item.at.getTime(),
  };
  return {
    id: item.id,
    title: item.title,
    body: item.body,
    largeBody: item.body,
    channelId: REMINDER_CHANNEL.id,
    smallIcon: SMALL_ICON,
    iconColor: ICON_COLOR,
    schedule: { at: item.at, allowWhileIdle: true },
    isExactNotification: exact,
    extra,
  };
}

function sameAlarm(pending: LocalNotificationSchema, wanted: LocalNotificationSchema): boolean {
  const a = pending.extra as Partial<ReminderExtra> | null | undefined;
  const b = wanted.extra as ReminderExtra;
  return (
    a?.v === b.v &&
    a.at === b.at &&
    pending.title === wanted.title &&
    pending.body === wanted.body &&
    (pending.isExactNotification ?? true) === wanted.isExactNotification
  );
}

export function createAndroidNotifier(deps: AndroidNotifierDeps): NotifierPort {
  const { plugin } = deps;
  let lastPlan: readonly PlannedNotification[] | null = null;
  let waitingForPermission = false;
  /** The reminder channel as it should read now (`setChannelText`); its id never changes. */
  let channel: Channel = REMINDER_CHANNEL;
  let channelReady: Promise<void> | null = null;

  /** Creates or renames the channel after any earlier creation, so the last text always wins. */
  const createChannel = (): Promise<void> => {
    const previous = channelReady ?? Promise.resolve();
    const wanted = channel;
    const created: Promise<void> = previous
      .catch(() => undefined)
      .then(() => plugin.createChannel(wanted))
      .catch((error: unknown) => {
        // Android 7 has no channels and notifications post without one.
        if (isUnavailable(error)) return;
        if (channelReady === created) channelReady = null;
        throw error;
      });
    channelReady = created;
    return created;
  };
  const ensureChannel = (): Promise<void> => channelReady ?? createChannel();
  const permission = async (): Promise<PermissionState> =>
    toPermission((await plugin.checkPermissions()).display);
  const exactAlarms = async (): Promise<'granted' | 'denied'> => {
    try {
      return (await plugin.checkExactNotificationSetting()).exact_alarm === 'granted'
        ? 'granted'
        : 'denied';
    } catch {
      return 'denied';
    }
  };

  async function syncNow(
    plan: readonly PlannedNotification[],
  ): Promise<{ scheduled: number; cancelled: number }> {
    lastPlan = plan;
    // `schedule()` would ask for the permission itself; asking belongs to onboarding and Settings.
    if ((await permission()) !== 'granted') {
      waitingForPermission = true;
      return { scheduled: 0, cancelled: 0 };
    }
    waitingForPermission = false;
    await ensureChannel();
    // Without exact alarms the plugin would open the system setting on every schedule() call;
    // inexact alarms are the graceful fallback (Settings shows a warning).
    const exact = (await exactAlarms()) === 'granted';
    const earliest = deps.now() + MIN_LEAD_MS;
    const wanted = new Map(
      plan
        .filter((item) => item.at.getTime() >= earliest)
        .map((item) => [item.id, toSchema(item, exact)] as const),
    );
    const { notifications: pending } = await plugin.getAll({ state: 'SCHEDULED' });
    const kept = new Set<number>();
    const cancel: { id: number }[] = [];
    for (const alarm of pending) {
      // About to fire or just past due (the system may deliver a little late): never cancel it.
      const at = (alarm.extra as Partial<ReminderExtra> | null | undefined)?.at;
      if (typeof at === 'number' && at < earliest) continue;
      const want = wanted.get(alarm.id);
      if (want && sameAlarm(alarm, want)) kept.add(alarm.id);
      else cancel.push({ id: alarm.id });
    }
    if (cancel.length > 0) await plugin.cancel({ notifications: cancel });
    const schedule = [...wanted.values()].filter((alarm) => !kept.has(alarm.id));
    if (schedule.length > 0) await plugin.schedule({ notifications: schedule });
    return { scheduled: schedule.length, cancelled: cancel.length };
  }

  // One sync at a time: interleaved read-compare-write passes could leave a stale alarm behind.
  let queue: Promise<unknown> = Promise.resolve();
  const sync = (
    plan: readonly PlannedNotification[],
  ): Promise<{ scheduled: number; cancelled: number }> => {
    const run = queue.then(() => syncNow(plan));
    queue = run.catch(() => undefined);
    return run;
  };

  deps.onResume?.(() => {
    if (!waitingForPermission || lastPlan === null) return;
    const plan = lastPlan;
    void sync(plan).catch((error: unknown) => {
      console.warn('Sleep Reminder: reminder sync after resume failed.', error);
    });
  });

  return {
    kind: 'android',
    permission,
    async requestPermission() {
      const state = toPermission((await plugin.requestPermissions()).display);
      if (state === 'granted' && waitingForPermission && lastPlan !== null) await sync(lastPlan);
      return state;
    },
    exactAlarms,
    sync,
    setChannelText(text) {
      if (channelReady && text.name === channel.name && text.description === channel.description) {
        return channelReady;
      }
      // Same id: Android renames the channel in place and keeps what the user set for it (sound,
      // importance); scheduled alarms refer to the id only.
      channel = { ...REMINDER_CHANNEL, name: text.name, description: text.description };
      return createChannel();
    },
    async showNow(n) {
      await ensureChannel();
      await plugin.schedule({
        notifications: [
          {
            id: TEST_NOTIFICATION_ID,
            title: n.title,
            body: n.body,
            largeBody: n.body,
            channelId: REMINDER_CHANNEL.id,
            smallIcon: SMALL_ICON,
            iconColor: ICON_COLOR,
            extra: { v: 1, category: n.category, test: true },
          },
        ],
      });
    },
  };
}

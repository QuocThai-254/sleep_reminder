import type { NotificationCategory, PlannedNotification } from './notifications';
import type { ScreenEvent } from './sleep';
import type { StoragePort } from './storage';

export type PermissionState = 'granted' | 'denied' | 'prompt';

/** Delivers notifications: OS alarms on Android, toast + browser notification on the web. */
export interface NotifierPort {
  readonly kind: 'web' | 'android';
  permission(): Promise<PermissionState>;
  requestPermission(): Promise<PermissionState>;
  exactAlarms(): Promise<'granted' | 'denied' | 'not-needed'>;
  /** Makes the scheduled set equal to `plan`. Idempotent. */
  sync(plan: readonly PlannedNotification[]): Promise<{ scheduled: number; cancelled: number }>;
  showNow(n: { title: string; body: string; category: NotificationCategory }): Promise<void>;
  /** Web only: fires due items as a toast and, when permitted, a browser notification. */
  checkDue?(now: Date): void;
  /**
   * Android only: names the reminder channel in the system settings in the UI language (the channel id
   * stays the same). `main.ts` calls it at start and after every language change.
   */
  setChannelText?(text: { name: string; description: string }): Promise<void>;
}

/** Device screen/lock/power events for the sleep diary (Android usage events; fake on the web). */
export interface ScreenEventsPort {
  status(): Promise<{ supported: boolean; granted: boolean }>;
  /** Opens the system "Usage access" settings. */
  openSettings(): Promise<void>;
  /** Events with `fromMs <= at < toMs`, sorted by time. */
  query(fromMs: number, toMs: number): Promise<ScreenEvent[]>;
  /** Returns and forgets the screen-off marks recorded while the app was open (fallback C). */
  consumeForegroundScreenOffs(): Promise<number[]>;
  /** Web preview/debug only: adds synthetic events to the fake source. */
  inject?(events: readonly ScreenEvent[]): void;
  /** Web preview/debug only: removes the synthetic events. */
  clear?(): void;
}

/** Everything that differs between the web preview and the Android app. */
export interface Platform {
  kind: 'web' | 'android';
  storage: StoragePort;
  notifier: NotifierPort;
  screenEvents: ScreenEventsPort;
  /** Light haptic tick where supported. */
  haptics(): void;
}

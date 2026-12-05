import type { DayKey } from './time';

/** Notification categories; each has exactly 50 messages (PROJECT AC2.2). */
export const NOTIFICATION_CATEGORIES = ['morning', 'lunch', 'afternoon'] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

/** Daily slot: 1 morning 08:00, 2 lunch 11:00, 3 and 4 afternoon. */
export type NotificationSlot = 1 | 2 | 3 | 4;

/**
 * Length of the rolling plan, in days (PROJECT AC2.4). The plan is refilled only when the app
 * opens, so this is how long the reminders go on without opening it; 90 days × 4 = 360 alarms
 * stays below Android's limit of 500 alarms per app.
 */
export const PLAN_DAYS = 90;

/** One scheduled notification of the plan. */
export interface PlannedNotification {
  /**
   * `Number(dayKey without '-') * 10 + slot`, e.g. 2026-12-04 slot 3 → 202612043.
   * Part of the contract: never change its format (AGENTS.md §7).
   */
  id: number;
  category: NotificationCategory;
  slot: NotificationSlot;
  dayKey: DayKey;
  /** Local fire time. */
  at: Date;
  title: string;
  body: string;
}

/** On/off switch per category (Settings, PROJECT AC2.8). */
export type NotificationPrefs = Record<NotificationCategory, boolean>;

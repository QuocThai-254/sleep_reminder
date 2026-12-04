import type { DayKey } from './time';

/** Device-state events read for the sleep diary (ARCHITECTURE §7, §9). */
export const SCREEN_EVENT_TYPES = [
  'screen-on',
  'screen-off',
  'unlock',
  'lock',
  'shutdown',
  'startup',
] as const;
export type ScreenEventType = (typeof SCREEN_EVENT_TYPES)[number];

export interface ScreenEvent {
  type: ScreenEventType;
  /** Epoch milliseconds. */
  at: number;
}

/** Parameters of the sleep-onset detection (ARCHITECTURE §7.4). */
export interface SleepDetectConfig {
  /** `HH:MM` on the evening date; nothing earlier is ever logged. Default `'18:00'`. */
  earliest: string;
  /** `HH:MM` after midnight; the stretch must still be going on at or start after it. Default `'00:20'`. */
  anchor: string;
  /** `HH:MM` after midnight; the stretch must start before it. Default `'08:00'`. */
  end: string;
  /** Minimum phone-free stretch, in minutes. Default 20 (owner decision 2026-12-04). */
  quietMinutes: number;
  /** Phones without a lock screen: shorter screen-on periods count as notification wake-ups. Default 30. */
  noKeyguardMinSessionSeconds: number;
}

/** Default detection parameters. */
export const DEFAULT_SLEEP_DETECT_CONFIG: Readonly<SleepDetectConfig> = Object.freeze({
  earliest: '18:00',
  anchor: '00:20',
  end: '08:00',
  quietMinutes: 20,
  noKeyguardMinSessionSeconds: 30,
});

/** The value stored for every diary entry (Vietnamese content, ADR-009). */
export const SLEEP_VALUE = 'khò khò';

/** One sleep-diary entry; at most one per night. */
export interface SleepLogEntry {
  /** Date of the evening the night belongs to (window 2026-12-04 00:20 → `'2026-12-03'`). */
  night: DayKey;
  /** ISO 8601 local time with offset, e.g. `'2026-12-04T01:12:00+07:00'`. */
  at: string;
  value: typeof SLEEP_VALUE;
  source: 'usage-events' | 'foreground';
  /** ISO 8601 instant. */
  createdAt: string;
}

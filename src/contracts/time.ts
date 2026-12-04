/**
 * Local calendar date `YYYY-MM-DD` in the device time zone.
 * Used for daily random choices, notification ids and sleep-diary night keys.
 * Part of the contract: never change its format (AGENTS.md §7).
 */
export type DayKey = string;

/**
 * Source of the current instant. App code never reads the system time directly (AGENTS.md §4);
 * it asks the injected clock so debug time travel and tests work.
 */
export interface Clock {
  /** Real or time-travelled instant. */
  now(): Date;
  /**
   * Subscribes to discontinuities: time travel or a speed change.
   * @returns a function that removes the subscription.
   */
  onJump(cb: () => void): () => void;
}

/** Cross-area conventions (ARCHITECTURE §5.1) as typed constants. */
import type { NotificationCategory } from './notifications';
import type { SettingKey } from './storage';

/**
 * Window event dispatched by the web notifier for in-page notifications (due items and `showNow`).
 * `main.ts` listens and shows the toast; areas never import the toast directly.
 */
export const NOTIFY_EVENT = 'sr:notify';

export interface NotifyEventDetail {
  title: string;
  body: string;
  category: NotificationCategory;
}

/**
 * Window event an area dispatches, with `cancelable: true`, after it saved a setting that `main.ts`
 * applies. `main.ts` claims it with `preventDefault()` and applies the change: it re-reads
 * `outfitOverride` (then ticks), re-syncs the notification plan for `notificationPrefs`, or switches the
 * UI to the saved `language`. When `dispatchEvent` returns `true`, nobody claimed it and the sender
 * applies its own fallback.
 */
export const SETTINGS_CHANGED_EVENT = 'sr:settings-changed';

export interface SettingsChangedEventDetail {
  /** The setting that was saved to storage before the event was dispatched. */
  key: SettingKey;
}

declare global {
  interface WindowEventMap {
    'sr:notify': CustomEvent<NotifyEventDetail>;
    'sr:settings-changed': CustomEvent<SettingsChangedEventDetail>;
  }
}

/**
 * Character SVG geometry shared by every pose: `viewBox="0 0 400 600"`, ground contact at (200, 590).
 */
export const CHARACTER_VIEWBOX = {
  width: 400,
  height: 600,
  groundX: 200,
  groundY: 590,
} as const;

/** `data-testid` values used by the e2e tests. Outfit buttons use `outfit-<id>`. */
export const TEST_IDS = {
  stage: 'stage',
  character: 'character',
  bubble: 'bubble',
  toast: 'toast',
  wardrobeButton: 'wardrobe-button',
  wardrobe: 'wardrobe',
  outfitAuto: 'outfit-auto',
  settingsButton: 'settings-button',
  settings: 'settings',
  debugPanel: 'debug-panel',
  diary: 'diary',
} as const;

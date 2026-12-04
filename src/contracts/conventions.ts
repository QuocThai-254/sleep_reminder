/** Cross-area conventions (ARCHITECTURE §5.1) as typed constants. */
import type { NotificationCategory } from './notifications';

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

declare global {
  interface WindowEventMap {
    'sr:notify': CustomEvent<NotifyEventDetail>;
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

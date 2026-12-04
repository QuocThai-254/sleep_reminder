import type { SettingKey } from '../contracts';
import { SETTINGS_CHANGED_EVENT } from '../contracts';

/** What to do when another area saved one of the settings `main.ts` holds in memory, by key. */
export type SettingsChangeHandlers = Partial<Record<SettingKey, () => void>>;

/**
 * Claims `SETTINGS_CHANGED_EVENT` for the keys that have a handler (ARCHITECTURE §5.1): calls
 * `preventDefault()`, so the sender skips its fallback, then runs the handler. Events for other keys stay
 * unclaimed. Returns a function that stops listening.
 */
export function claimSettingsChanges(target: Window, handlers: SettingsChangeHandlers): () => void {
  const listener = (event: WindowEventMap[typeof SETTINGS_CHANGED_EVENT]): void => {
    const handler = handlers[event.detail.key];
    if (!handler) return;
    event.preventDefault();
    handler();
  };
  target.addEventListener(SETTINGS_CHANGED_EVENT, listener);
  return () => {
    target.removeEventListener(SETTINGS_CHANGED_EVENT, listener);
  };
}

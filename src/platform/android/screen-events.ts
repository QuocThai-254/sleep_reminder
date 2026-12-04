/**
 * Android ScreenEventsPort over the local `ScreenEvents` plugin (ARCHITECTURE §9; Java in
 * android/app/src/main/java/io/github/quocthai254/sleepreminder/ScreenEventsPlugin.java).
 * Native code returns only the six device-state usage-event codes, never package names.
 */
import type { ScreenEvent, ScreenEventsPort, ScreenEventType } from '../../contracts';

export interface ScreenEventsNative {
  status(): Promise<{ supported: boolean; granted: boolean }>;
  openSettings(): Promise<void>;
  query(options: { from: number; to: number }): Promise<{ events: { type: number; at: number }[] }>;
  consumeForegroundScreenOffs(): Promise<{ marks: number[] }>;
}

/** `UsageEvents.Event` codes → contract types. */
export const USAGE_EVENT_TYPES: Readonly<Record<number, ScreenEventType>> = {
  15: 'screen-on', // SCREEN_INTERACTIVE
  16: 'screen-off', // SCREEN_NON_INTERACTIVE
  17: 'lock', // KEYGUARD_SHOWN
  18: 'unlock', // KEYGUARD_HIDDEN
  26: 'shutdown', // DEVICE_SHUTDOWN
  27: 'startup', // DEVICE_STARTUP
};

export function createAndroidScreenEvents(native: ScreenEventsNative): ScreenEventsPort {
  return {
    status: () => native.status(),
    openSettings: () => native.openSettings(),
    async query(fromMs, toMs) {
      const { events } = await native.query({ from: fromMs, to: toMs });
      return events
        .flatMap((event): ScreenEvent[] => {
          const type = USAGE_EVENT_TYPES[event.type];
          return type !== undefined && Number.isFinite(event.at) ? [{ type, at: event.at }] : [];
        })
        .sort((a, b) => a.at - b.at);
    },
    async consumeForegroundScreenOffs() {
      const { marks } = await native.consumeForegroundScreenOffs();
      return marks.filter((at) => Number.isFinite(at));
    },
  };
}

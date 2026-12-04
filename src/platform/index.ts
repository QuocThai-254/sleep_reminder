/**
 * Platform adapters (session 05; ARCHITECTURE §9). `createPlatform` returns the Android platform inside
 * the Capacitor app and the web preview platform in a browser; `runSleepDiary` fills the hidden diary.
 */
import { Capacitor } from '@capacitor/core';
import type { Platform } from '../contracts';
import { createClock } from '../core';
import { createStorage } from './storage';
import { createWebNotifier } from './web-notifier';
import { createSyntheticScreenEvents } from './web-screen-events';

export { runSleepDiary } from './sleep-diary';

// Device time for bookkeeping (`updatedAt`) and alarms; the app clock may be time-travelled.
const deviceClock = createClock();
const deviceNow = (): Date => deviceClock.now();

function haptics(): void {
  if (typeof navigator.vibrate === 'function') navigator.vibrate(10);
}

/** Asks the browser not to evict the diary under storage pressure (ARCHITECTURE §8). */
function requestPersistentStorage(): void {
  try {
    void navigator.storage?.persist?.().catch(() => undefined);
  } catch {
    // Not supported.
  }
}

export async function createPlatform(): Promise<Platform> {
  requestPersistentStorage();
  if (Capacitor.isNativePlatform()) {
    const { createAndroidPlatform } = await import('./android');
    return createAndroidPlatform({ now: deviceNow, haptics });
  }
  return {
    kind: 'web',
    storage: await createStorage(deviceNow),
    notifier: createWebNotifier(),
    screenEvents: createSyntheticScreenEvents(),
    haptics,
  };
}

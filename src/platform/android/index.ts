/**
 * The Android platform (ARCHITECTURE §9): IndexedDB in the WebView, local notifications, the native
 * `ScreenEvents` plugin. Loaded only inside the Capacitor app.
 */
import { App } from '@capacitor/app';
import { registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Platform } from '../../contracts';
import { createStorage } from '../storage';
import { registerBackButton } from './back';
import { createAndroidNotifier } from './notifier';
import type { ScreenEventsNative } from './screen-events';
import { createAndroidScreenEvents } from './screen-events';

export async function createAndroidPlatform(deps: {
  now: () => Date;
  haptics: () => void;
}): Promise<Platform> {
  const notifier = createAndroidNotifier({
    plugin: LocalNotifications,
    now: () => deps.now().getTime(),
    onResume(listener) {
      void App.addListener('resume', listener);
    },
  });
  registerBackButton(App);
  return {
    kind: 'android',
    storage: await createStorage(deps.now),
    notifier,
    screenEvents: createAndroidScreenEvents(registerPlugin<ScreenEventsNative>('ScreenEvents')),
    haptics: deps.haptics,
  };
}

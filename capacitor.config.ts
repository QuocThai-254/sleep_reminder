import type { CapacitorConfig } from '@capacitor/cli';

/** Capacitor shell of the Android app (ARCHITECTURE §9, §12). Build the web part with VITE_TARGET=android. */
const config: CapacitorConfig = {
  appId: 'io.github.quocthai254.sleepreminder',
  appName: 'Sleep Reminder',
  webDir: 'dist',
  android: {
    // Local assets only: no remote content and no http content inside the app.
    allowMixedContent: false,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_sleep_reminder',
      iconColor: '#D9688B',
    },
    SystemBars: {
      // index.html asks for viewport-fit=cover; the stage runs edge to edge.
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;

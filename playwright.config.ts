import { defineConfig } from '@playwright/test';

// The config runs in Node; declare the one Node global it needs instead of depending on @types/node.
declare const process: { env: Record<string, string | undefined> };

const isCI = Boolean(process.env.CI);
const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}/`;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: BASE_URL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'phone',
      // Locally the installed Edge (browser downloads may be blocked); CI installs Chromium (AGENTS.md §12).
      use: isCI ? { browserName: 'chromium' } : { browserName: 'chromium', channel: 'msedge' },
    },
  ],
  webServer: {
    // Always test a fresh production build served on 127.0.0.1 only.
    command: 'npm run build && npm run preview',
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});

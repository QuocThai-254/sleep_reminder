import { defineConfig } from '@playwright/test';

// The config runs in Node; declare the one Node global it needs instead of depending on @types/node.
declare const process: { env: Record<string, string | undefined> };

/** Port of the e2e server: `E2E_PORT` (1024–65535), default 4173. */
function resolvePort(value: string | undefined): number {
  if (value === undefined || value === '') return 4173;
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1024 || port > 65535) {
    throw new Error(`E2E_PORT must be a port number from 1024 to 65535, got "${value}".`);
  }
  return port;
}

const isCI = Boolean(process.env.CI);
const PORT = resolvePort(process.env.E2E_PORT);
const BASE_URL = `http://127.0.0.1:${PORT}/`;
/**
 * Local runs share the machine with other worktrees and the Android emulator, so they use at most 4
 * workers (Playwright's default is half the logical cores, which machines with up to 8 cores keep).
 * CI keeps the default. `--workers=N` on the command line overrides both.
 */
const LOCAL_MAX_WORKERS = 4;
const defaultWorkers = Math.max(1, Math.floor(navigator.hardwareConcurrency / 2));

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? undefined : Math.min(LOCAL_MAX_WORKERS, defaultWorkers),
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: BASE_URL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    // The UI language follows the device language: the suite always runs as an English device.
    locale: 'en-US',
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
    // Always a fresh production build of this checkout, served on 127.0.0.1. Never reuse a running server
    // (it may belong to another worktree): a busy port fails the run (Playwright's check, --strictPort).
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});

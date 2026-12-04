/**
 * Shared Playwright fixtures (owner: session 06).
 *
 * Every test runs in the phone's time zone on an English device (the UI language follows the device
 * language) and is guarded: it fails when the page sends a request to a host other than
 * 127.0.0.1/localhost (PROJECT §6), violates the CSP (ARCHITECTURE §10), throws, or logs
 * `console.error`. A recorder installed before the app starts (`window.__qa`) captures in-page
 * notifications (`sr:notify`, ARCHITECTURE §5.1), haptic ticks, browser-notification calls and
 * permission prompts; the real APIs are not called, so no OS notification or prompt appears.
 */
import { test as base, expect, type Page } from '@playwright/test';
import { TIME_ZONE } from './app';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const NETWORK_PROTOCOLS = new Set(['http:', 'https:', 'ws:', 'wss:']);

export interface NotifyRecord {
  title: string;
  body: string;
  category: string;
  /** `Date.now()` of the page when the event fired (fake time under `page.clock`). */
  at: number;
}

export interface QaRecord {
  notify: NotifyRecord[];
  vibrate: unknown[];
  shown: { title: string; body: string }[];
  permissionRequests: number;
}

export interface Guard {
  /** Console errors matching `pattern` are expected in this test. */
  allowConsoleError(pattern: RegExp): void;
}

/** Runs in the page before any app script (stringified by Playwright: keep it self-contained). */
function installRecorder(): void {
  type Report = (kind: string, detail: string) => Promise<void>;
  const record = { notify: [], vibrate: [], shown: [], permissionRequests: 0 } as {
    notify: unknown[];
    vibrate: unknown[];
    shown: unknown[];
    permissionRequests: number;
  };
  Object.defineProperty(window, '__qa', { value: record, configurable: true });

  window.addEventListener('sr:notify', (event) => {
    const detail = (event as CustomEvent<{ title: string; body: string; category: string }>).detail;
    record.notify.push({ ...detail, at: Date.now() });
  });
  document.addEventListener('securitypolicyviolation', (event) => {
    const report = (window as unknown as { __qaReport?: Report }).__qaReport;
    void report?.('csp', `${event.violatedDirective} ${event.blockedURI}`);
  });
  Object.defineProperty(Navigator.prototype, 'vibrate', {
    configurable: true,
    value(pattern: unknown) {
      record.vibrate.push(pattern);
      return true;
    },
  });
  if (typeof ServiceWorkerRegistration !== 'undefined') {
    Object.defineProperty(ServiceWorkerRegistration.prototype, 'showNotification', {
      configurable: true,
      value(title: string, options?: { body?: string }) {
        record.shown.push({ title, body: options?.body ?? '' });
        return Promise.resolve();
      },
    });
  }
  if (typeof Notification !== 'undefined') {
    Object.defineProperty(Notification, 'requestPermission', {
      configurable: true,
      value() {
        record.permissionRequests += 1;
        return Promise.resolve(Notification.permission);
      },
    });
  }
}

export const test = base.extend<{ guard: Guard }>({
  timezoneId: TIME_ZONE,
  // An English device: the UI language follows the device language, so language tests opt into vi-VN.
  locale: 'en-US',
  guard: [
    async ({ page }, use) => {
      const external: string[] = [];
      const csp: string[] = [];
      const errors: string[] = [];
      const allowed: RegExp[] = [];
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (NETWORK_PROTOCOLS.has(url.protocol) && !LOCAL_HOSTS.has(url.hostname)) {
          external.push(request.url());
        }
      });
      page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
      });
      await page.exposeFunction('__qaReport', (kind: string, detail: string) => {
        if (kind === 'csp') csp.push(detail);
      });
      await page.addInitScript(installRecorder);

      await use({ allowConsoleError: (pattern) => allowed.push(pattern) });

      expect(external, 'requests to hosts other than 127.0.0.1 (PROJECT §6)').toEqual([]);
      expect(csp, 'CSP violations (ARCHITECTURE §10)').toEqual([]);
      const unexpected = errors.filter((error) => !allowed.some((pattern) => pattern.test(error)));
      expect(unexpected, 'page errors and console errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** `QA_STRICT=1` runs pending and known-defect tests for real (docs/qa/README.md). */
const STRICT = process.env.QA_STRICT === '1';

/** A test of a feature that has not landed yet: skipped (`fixme`) unless `QA_STRICT=1`. */
export function notLanded(reason: string): void {
  test.fixme(!STRICT, reason);
}

/**
 * A test that shows a reported product defect: expected to fail unless `QA_STRICT=1`. When the defect
 * is fixed the test passes, Playwright reports "expected to fail" and QA removes this marker.
 */
export function knownDefect(id: string, reason: string): void {
  test.fail(!STRICT, `${id}: ${reason}`);
}

/** The recorder of the current document. */
export async function qaRecord(page: Page): Promise<QaRecord> {
  return page.evaluate(() => {
    const record = (window as unknown as { __qa?: QaRecord }).__qa;
    if (!record) throw new Error('The QA recorder is not installed.');
    return JSON.parse(JSON.stringify(record)) as QaRecord;
  });
}

/**
 * Makes the page look hidden or visible to the app (`document.hidden`, `visibilityState`) and
 * dispatches `visibilitychange`, like switching apps on the phone.
 */
export async function setPageHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (value ? 'hidden' : 'visible'),
    });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

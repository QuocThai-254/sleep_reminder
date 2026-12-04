/**
 * Direct access to the app's IndexedDB database (ARCHITECTURE §8) for e2e tests (owner: session 06):
 * writing stored settings as an older or damaged install would have left them, and requesting a schema
 * upgrade the way a newer app version in another tab would.
 */
import type { BrowserContext, Page } from '@playwright/test';

const DB_NAME = 'sleep-reminder';

/** Writes `settings` rows `{ key, value, updatedAt }` as they are, without validation. */
export async function putSettings(page: Page, values: Record<string, unknown>): Promise<void> {
  await page.evaluate(
    ({ name, records }) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onerror = () => reject(request.error ?? new Error('open failed'));
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('settings', 'readwrite');
          for (const [key, value] of Object.entries(records)) {
            tx.objectStore('settings').put({ key, value, updatedAt: '2026-12-04T00:00:00.000Z' });
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error ?? new Error('write failed'));
        };
      }),
    { name: DB_NAME, records: values },
  );
}

/** A page of the app's origin that does not run the app (a licence file of public/). */
export async function sameOriginPage(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto('./licenses/nunito-OFL.txt');
  return page;
}

/**
 * Opens the database at `version` from `page`, adding a store when it upgrades, like a newer app
 * version would. Returns the request's events in order (`upgradeneeded`, `blocked`, `success`, `error …`),
 * ending with `pending` when it has not finished after `waitMs`.
 */
export function openDatabaseAt(page: Page, version: number, waitMs = 3_000): Promise<string[]> {
  return page.evaluate(
    ({ name, target, wait }) =>
      new Promise<string[]>((resolve) => {
        const events: string[] = [];
        const request = indexedDB.open(name, target);
        request.onupgradeneeded = () => {
          events.push('upgradeneeded');
          request.result.createObjectStore(`qa_v${target}`);
        };
        request.onblocked = () => events.push('blocked');
        request.onsuccess = () => {
          events.push('success');
          request.result.close();
          resolve(events);
        };
        request.onerror = () => {
          events.push(`error ${request.error?.name ?? ''}`.trim());
          resolve(events);
        };
        setTimeout(() => resolve([...events, 'pending']), wait);
      }),
    { name: DB_NAME, target: version, wait: waitMs },
  );
}

/**
 * Hidden sleep diary in the web preview (owner: session 06): PROJECT AC7.1–AC7.6 and AC8.2.
 * Real Android screen events are covered by the device checklist (docs/TEST_PLAN.md §5); here the
 * debug panel injects synthetic events (ARCHITECTURE §7.5). Expected values follow the owner rule of
 * 2026-12-04: the start of the first ≥ 20-minute phone-free stretch that covers 00:20 or starts
 * before 08:00, never before 18:00 (ADR-015).
 */
import type { Locator, Page } from '@playwright/test';
import type { ScreenEventType, SleepLogEntry } from '../../src/contracts/index.ts';
import { TEST_IDS } from '../../src/contracts/index.ts';
import { DAY, local, openApp } from './support/app';
import { expect, knownDefect, test } from './support/fixtures';
import { openDebugPanel } from './support/debug';
import { AREA_HOOKS, DEBUG_HOOKS } from './support/hooks';
import { openDatabaseAt, sameOriginPage } from './support/storage';

const diary = (page: Page): Locator => page.getByTestId(TEST_IDS.diary);
const rows = (page: Page): Locator =>
  diary(page).getByTestId(AREA_HOOKS.diaryList).locator('li[data-night]');

async function openDiary(page: Page): Promise<Locator> {
  await page.getByTestId(TEST_IDS.settingsButton).click();
  const settings = page.getByTestId(TEST_IDS.settings);
  await expect(settings).toBeVisible();
  await settings.getByTestId(AREA_HOOKS.openDiary).click();
  await expect(diary(page)).toBeVisible();
  return diary(page);
}

/** Writes entries straight into the `sleep_log` store of ARCHITECTURE §8 (database version 1). */
async function seedDiary(page: Page, entries: readonly SleepLogEntry[]): Promise<void> {
  await page.evaluate(
    (values) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('sleep-reminder');
        request.onerror = () => reject(request.error ?? new Error('open failed'));
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('sleep_log', 'readwrite');
          for (const value of values) tx.objectStore('sleep_log').put(value);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error ?? new Error('write failed'));
        };
      }),
    entries,
  );
}

const entry = (night: string, at: string): SleepLogEntry => ({
  night,
  at,
  value: 'khò khò',
  source: 'usage-events',
  createdAt: '2026-12-04T00:30:00.000Z',
});

type Events = readonly (readonly [ScreenEventType, string])[];

/** sessionStorage key of the web preview's synthetic screen events (src/platform/web-screen-events.ts). */
const SYNTHETIC_EVENTS_KEY = 'sr:synthetic-screen-events';

/**
 * Adds local-time screen events to the web preview's synthetic source (what the debug panel does,
 * ARCHITECTURE §7.5) and reloads, so `runSleepDiary` runs on start like on a phone in the morning.
 */
async function inject(page: Page, events: Events): Promise<void> {
  await page.evaluate(
    ({ key, added }) => {
      const current = JSON.parse(sessionStorage.getItem(key) ?? '[]') as unknown[];
      sessionStorage.setItem(key, JSON.stringify([...current, ...added]));
    },
    {
      key: SYNTHETIC_EVENTS_KEY,
      added: events.map(([type, at]) => ({ type, at: local(at).getTime() })),
    },
  );
  await page.reload();
  await expect(page.getByTestId(TEST_IDS.stage)).toHaveAttribute('data-scene', /.+/);
}

/** Number of stored diary entries, read from IndexedDB (ARCHITECTURE §8). */
async function storedEntries(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const request = indexedDB.open('sleep-reminder');
        request.onerror = () => reject(request.error ?? new Error('open failed'));
        request.onsuccess = () => {
          const db = request.result;
          const count = db.transaction('sleep_log').objectStore('sleep_log').count();
          count.onsuccess = () => {
            db.close();
            resolve(count.result);
          };
          count.onerror = () => reject(count.error ?? new Error('count failed'));
        };
      }),
  );
}

/** Waits until the diary run after a reload has stored `expected` entries (or settled at 0). */
async function expectStored(page: Page, expected: number): Promise<void> {
  if (expected === 0) await page.waitForTimeout(1_500);
  await expect.poll(() => storedEntries(page), { timeout: 5_000 }).toBe(expected);
}

/** Night 2026-12-03 → 2026-12-04, examples of ARCHITECTURE §7.4 and PROJECT AC7.6. */
const N = '2026-12-03';
const M = '2026-12-04';
/** An unlocked session: screen on, unlock, then screen off. */
const use = (from: string, to: string): Events => [
  ['screen-on', from],
  ['unlock', from],
  ['screen-off', to],
];
/** The screen lights up for a notification and goes off without an unlock. */
const wake = (at: string): Events => [
  ['screen-on', at],
  ['screen-off', at],
];
const morning: Events = [
  ['screen-on', `${M}T07:30`],
  ['unlock', `${M}T07:30`],
];
const SCENARIOS: readonly { name: string; events: Events; expected: string | null }[] = [
  {
    name: 'already asleep before 00:20: the real start is logged',
    events: [...use(`${N}T22:00`, `${N}T23:10`), ...morning],
    expected: '23:10',
  },
  {
    name: 'a short break before 00:20 does not count; use past 00:20 does',
    events: [...use(`${N}T21:00`, `${N}T21:30`), ...use(`${N}T22:10`, `${M}T00:40`), ...morning],
    expected: '00:40',
  },
  {
    name: 'phone down 00:10, unlocked 00:25, asleep from 00:50',
    events: [...use(`${N}T23:00`, `${M}T00:10`), ...use(`${M}T00:25`, `${M}T00:50`), ...morning],
    expected: '00:50',
  },
  {
    name: 'notification wake-ups (screen on without unlock) are not use',
    events: [
      ...use(`${N}T23:00`, `${N}T23:30`),
      ...wake(`${M}T01:00`),
      ...wake(`${M}T03:00`),
      ...morning,
    ],
    expected: '23:30',
  },
  {
    name: 'powered off for the night',
    events: [
      ['screen-on', `${N}T23:00`],
      ['unlock', `${N}T23:00`],
      ['shutdown', `${N}T23:45`],
      ['startup', `${M}T07:00`],
      ...morning,
    ],
    expected: '23:45',
  },
  {
    name: 'a stretch shorter than 20 minutes does not count',
    events: [...use(`${N}T23:00`, `${M}T00:30`), ...use(`${M}T00:45`, `${M}T01:05`), ...morning],
    expected: '01:05',
  },
  {
    name: 'untouched since the afternoon: nothing',
    events: [...use(`${N}T15:00`, `${N}T16:00`), ...use(`${M}T08:30`, `${M}T08:40`)],
    expected: null,
  },
  {
    name: 'used all night without a 20-minute break before 08:00: nothing',
    events: Array.from({ length: 12 }, (_, index) => {
      const hour = (21 + index) % 24;
      const date = hour >= 21 ? N : M;
      const at = (minute: number): string =>
        `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      return use(at(0), at(45));
    }).flat(),
    expected: null,
  },
];

test.describe('sleep diary (AC7.x)', () => {
  test('E-DIA-01 the diary is reachable only from Settings', async ({ page }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    await expect(diary(page)).toBeHidden();
    await expect(page.getByText(/khò khò|sleep diary/i).filter({ visible: true })).toHaveCount(0);
    const actions = page.getByRole('navigation', { name: 'Actions' }).getByRole('button');
    for (const name of await actions.evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label') ?? button.textContent ?? ''),
    )) {
      expect(name, 'no diary button on the main screen').not.toMatch(/diary|sleep/i);
    }

    const opened = await openDiary(page);
    await expect(page.getByTestId(TEST_IDS.settings)).toBeHidden();
    await expect(opened.getByRole('listitem')).toHaveCount(0);
  });

  for (const scenario of SCENARIOS) {
    test(`E-DIA-02 ${scenario.name}`, async ({ page }) => {
      await openApp(page, { at: `${M}T09:00` });
      await inject(page, scenario.events);
      await expectStored(page, scenario.expected === null ? 0 : 1);
      await openDiary(page);
      if (scenario.expected === null) {
        await expect(rows(page)).toHaveCount(0);
        return;
      }
      await expect(rows(page)).toHaveCount(1);
      await expect(rows(page).first()).toHaveAttribute('data-night', N);
      await expect(rows(page).first()).toContainText(scenario.expected);
      await expect(rows(page).first()).toContainText('khò khò');
    });
  }

  test('E-DIA-03 one entry per night, even when the diary runs again', async ({ page }) => {
    await openApp(page, { at: `${M}T09:00` });
    await inject(page, SCENARIOS[0]!.events);
    await expectStored(page, 1);
    await inject(page, SCENARIOS[1]!.events); // more events for the same night, diary runs again
    await expectStored(page, 1);
    await openDiary(page);
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText('23:10');
  });

  /** The panel's sleep presets (src/ui/debug/presets.ts) with the result ARCHITECTURE §7.4 gives. */
  const PRESETS: readonly [id: string, expected: string | null][] = [
    ['asleep-2310', '23:10'],
    ['shower-then-0040', '00:40'],
    ['asleep-2330-notifications', '23:30'],
    ['notifications-only', null],
    ['untouched-1600', null],
    ['used-all-night', null],
    ['power-off-0050', '00:50'],
    ['no-lock-2345', '23:45'],
  ];
  for (const [id, expected] of PRESETS) {
    test(`E-DIA-06 debug panel preset ${id} reaches the diary (AC8.2)`, async ({ page }) => {
      await openApp(page, { at: `${M}T09:00` });
      const root = await openDebugPanel(page, 'diary');
      await root.locator(DEBUG_HOOKS.preset(id)).click();
      await expect(root.getByTestId('debug-diary-status')).toContainText(/added \d/);
      await expectStored(page, expected === null ? 0 : 1);
      await root.locator('summary').first().click(); // collapse the panel
      await openDiary(page);
      if (expected === null) {
        await expect(rows(page)).toHaveCount(0);
        return;
      }
      await expect(rows(page)).toHaveCount(1);
      await expect(rows(page).first()).toHaveAttribute('data-night', N);
      await expect(rows(page).first()).toContainText(expected);
    });
  }

  test('E-DIA-04 the diary lists date, time and "khò khò", newest first; Clear all asks once', async ({
    page,
  }) => {
    await openApp(page, { at: `${M}T09:00` });
    await seedDiary(page, [
      entry('2026-12-01', '2026-12-02T00:41:00+07:00'),
      entry('2026-12-03', '2026-12-03T23:10:00+07:00'),
    ]);
    const opened = await openDiary(page);
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).nth(0)).toHaveAttribute('data-night', '2026-12-03');
    await expect(rows(page).nth(0)).toContainText('2026-12-03');
    await expect(rows(page).nth(0)).toContainText('23:10');
    await expect(rows(page).nth(0)).toContainText('khò khò');
    await expect(rows(page).nth(1)).toHaveAttribute('data-night', '2026-12-01');
    await expect(rows(page).nth(1)).toContainText('00:41');

    const clear = opened.getByTestId(AREA_HOOKS.diaryClear);
    await clear.click();
    await expect(rows(page), 'the first tap only asks for confirmation').toHaveCount(2);
    await clear.click();
    await expect(rows(page)).toHaveCount(0);
  });

  test('E-DIA-05 entries stay on the device across reloads (IndexedDB)', async ({ page }) => {
    await openApp(page, { at: `${M}T09:00` });
    await seedDiary(page, [entry('2026-12-03', '2026-12-03T23:10:00+07:00')]);
    await page.reload();
    await openDiary(page);
    await expect(rows(page)).toHaveCount(1);
    const databases = await page.evaluate(async () =>
      (await indexedDB.databases()).map((db) => `${db.name}@${db.version}`),
    );
    expect(databases).toContain('sleep-reminder@1');
  });

  test('E-DIA-07 an app older than its database shows the data and deletes nothing (AGENTS §7)', async ({
    page,
    context,
  }) => {
    await openApp(page, { at: `${M}T09:00` });
    await seedDiary(page, [entry(N, `${N}T23:10:00+07:00`)]);
    const newer = await sameOriginPage(context);
    expect(await openDatabaseAt(newer, 2), 'the open app gives way to a newer version').toEqual([
      'upgradeneeded',
      'success',
    ]);
    await page.reload();
    await expect(page.getByTestId(TEST_IDS.stage)).toHaveAttribute('data-scene', /.+/);
    const opened = await openDiary(page);
    await expect(rows(page)).toHaveCount(1);
    const clear = opened.getByTestId(AREA_HOOKS.diaryClear);
    await clear.click();
    await clear.click();
    await expect(rows(page), 'read-only: nothing is deleted').toHaveCount(1);
    await page.reload();
    await expect(page.getByTestId(TEST_IDS.stage)).toHaveAttribute('data-scene', /.+/);
    expect(await storedEntries(page), 'the newer database keeps its entries').toBe(1);
    const databases = await page.evaluate(async () =>
      (await indexedDB.databases()).map((db) => `${db.name}@${db.version}`),
    );
    expect(databases).toContain('sleep-reminder@2');
  });

  test('E-DIA-08 an app running read-only never blocks the next upgrade', async ({
    page,
    context,
  }) => {
    knownDefect(
      'QA-011',
      '05, storage: the read-only connection has no versionchange handler and blocks upgrades.',
    );
    await openApp(page, { at: `${M}T09:00` });
    const newer = await sameOriginPage(context);
    expect(await openDatabaseAt(newer, 2)).toContain('success');
    await page.reload();
    await expect(page.getByTestId(TEST_IDS.stage)).toHaveAttribute('data-scene', /.+/);
    expect(
      await openDatabaseAt(newer, 3),
      'a newer version upgrades while the read-only app is open',
    ).toContain('success');
  });
});

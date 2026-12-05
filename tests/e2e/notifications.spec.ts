/**
 * Notifications in the web preview (owner: session 06): PROJECT AC2.1–AC2.3, AC2.7, AC2.8.
 * The Android notification bar itself is covered by the device checklist (docs/TEST_PLAN.md §5).
 * Fired notifications are observed through the `sr:notify` event (ARCHITECTURE §5.1).
 */
import type { Page } from '@playwright/test';
import { NOTIFICATION_CATEGORIES, PLAN_DAYS, TEST_IDS } from '../../src/contracts/index.ts';
import { DAY, local, openApp } from './support/app';
import { expect, type NotifyRecord, qaRecord, test } from './support/fixtures';
import { openDebugPanel } from './support/debug';
import { AREA_HOOKS, DEBUG_HOOKS } from './support/hooks';

/** Lets the fake clock run from its current time to `until` in steps shorter than the 60 s due window. */
async function runUntil(page: Page, from: Date, until: Date, stepMs = 59_000): Promise<void> {
  for (let t = from.getTime(); t < until.getTime(); t += stepMs) {
    await page.clock.fastForward(stepMs);
  }
}

const hhmm = (at: number): string =>
  new Date(at).toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
  });

/** Plan id of `slot` on the day `offset` days after DAY (ARCHITECTURE §6: YYYYMMDD * 10 + slot). */
function planId(offset: number, slot: number): string {
  const [year, month, day] = DAY.split('-').map(Number) as [number, number, number];
  const key = new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10);
  return `${key.replaceAll('-', '')}${slot}`;
}

test.describe('notifications in the web preview (AC2.7)', () => {
  test('E-NTF-01 a planned time passing while the app is open shows the toast', async ({
    page,
  }) => {
    await page.clock.install({ time: local(`${DAY}T10:59:00`) });
    await page.clock.pauseAt(local(`${DAY}T10:59:50`));
    await openApp(page, { debug: true });
    await page.clock.runFor(15_000); // 11:00:05

    const { notify } = await qaRecord(page);
    expect(notify.map((n) => n.category)).toEqual(['lunch']);
    const [lunch] = notify as [NotifyRecord];
    expect(lunch.at - local(`${DAY}T11:00:00`).getTime()).toBeLessThanOrEqual(5_000);
    expect(lunch.title.trim().length, 'title').toBeGreaterThan(0);
    expect(lunch.body.trim().length, 'body').toBeGreaterThan(0);

    const toast = page.getByTestId(TEST_IDS.toast);
    await expect(toast).toBeVisible();
    await expect(toast).toHaveAttribute('role', 'status');
    await expect(toast).toContainText(lunch.title);
    await expect(toast, 'the full text, not truncated').toContainText(lunch.body);
  });

  test('E-NTF-02 one day: 08:00, 11:00 and two afternoon times; nothing 18:00–08:00', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const start = local(`${DAY}T00:00:30`);
    await page.clock.install({ time: local(`${DAY}T00:00:00`) });
    await page.clock.pauseAt(start);
    await openApp(page, { debug: true });
    await runUntil(page, start, local('2026-12-05T00:00:30'));

    const { notify } = await qaRecord(page);
    const summary = notify.map((n) => `${hhmm(n.at)} ${n.category}`);
    expect(
      notify.map((n) => n.category),
      summary.join(', '),
    ).toEqual(['morning', 'lunch', 'afternoon', 'afternoon']);
    const [morning, lunch, first, second] = notify as [
      NotifyRecord,
      NotifyRecord,
      NotifyRecord,
      NotifyRecord,
    ];
    const within = (n: NotifyRecord, from: string, toExclusive: string): void => {
      expect(n.at, `${n.category} at ${hhmm(n.at)}`).toBeGreaterThanOrEqual(local(from).getTime());
      expect(n.at, `${n.category} at ${hhmm(n.at)}`).toBeLessThan(local(toExclusive).getTime());
    };
    within(morning, `${DAY}T08:00`, `${DAY}T08:01`);
    within(lunch, `${DAY}T11:00`, `${DAY}T11:01`);
    within(first, `${DAY}T13:00`, `${DAY}T18:00`);
    within(second, `${DAY}T13:00`, `${DAY}T18:01`); // fires up to 59 s after a 17:59 slot
    expect(second.at - first.at, 'afternoon gap').toBeGreaterThanOrEqual(60 * 60_000 - 59_000);
  });

  test('E-NTF-03 the two afternoon messages of a day differ', async ({ page }) => {
    const start = local(`${DAY}T12:59:30`);
    await page.clock.install({ time: local(`${DAY}T12:59:00`) });
    await page.clock.pauseAt(start);
    await openApp(page, { debug: true });
    await runUntil(page, start, local(`${DAY}T18:00:30`));
    const afternoon = (await qaRecord(page)).notify.filter((n) => n.category === 'afternoon');
    expect(afternoon).toHaveLength(2);
    expect(afternoon[0]!.body).not.toBe(afternoon[1]!.body);
  });

  test('E-NTF-04 the debug panel sends a notification of each category', async ({ page }) => {
    await openApp(page, { debug: true });
    const root = await openDebugPanel(page, 'plan');
    for (const category of NOTIFICATION_CATEGORIES) {
      await root.locator(DEBUG_HOOKS.notify(category)).click();
      await expect
        .poll(async () => (await qaRecord(page)).notify.at(-1)?.category, { message: category })
        .toBe(category);
      const last = (await qaRecord(page)).notify.at(-1);
      await expect(page.getByTestId(TEST_IDS.toast).first()).toContainText(last?.body ?? '<none>');
    }
  });

  test('E-NTF-05 with permission, a due item also becomes a browser notification', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['notifications']);
    await page.clock.install({ time: local(`${DAY}T07:59:00`) });
    await page.clock.pauseAt(local(`${DAY}T07:59:50`));
    await openApp(page, { debug: true });
    await page.clock.runFor(15_000);
    await expect
      .poll(async () => (await qaRecord(page)).shown, { message: 'showNotification calls' })
      .toHaveLength(1);
    const { notify, shown } = await qaRecord(page);
    expect(shown[0]).toEqual({ title: notify[0]?.title, body: notify[0]?.body });
  });

  test('E-NTF-06 the web preview does not ask for notification permission by itself', async ({
    page,
  }) => {
    await openApp(page, { debug: true });
    await page.waitForTimeout(1_000);
    expect((await qaRecord(page)).permissionRequests).toBe(0);
  });

  test('E-NTF-07 a category switched off in Settings sends nothing (AC2.8)', async ({ page }) => {
    const start = local(`${DAY}T10:58:00`);
    await page.clock.install({ time: local(`${DAY}T10:57:00`) });
    await page.clock.pauseAt(start);
    await openApp(page, { debug: true });
    await page.getByTestId(TEST_IDS.settingsButton).click();
    await page.getByTestId(AREA_HOOKS.notify('lunch')).setChecked(false);
    await page.keyboard.press('Escape');
    await runUntil(page, start, local(`${DAY}T11:05:00`));
    expect((await qaRecord(page)).notify).toEqual([]);
  });

  test(`E-NTF-08 the plan lists ${PLAN_DAYS} days and matches what fires (AC2.3, AC2.7)`, async ({
    page,
  }) => {
    const start = local(`${DAY}T07:59:30`);
    await page.clock.install({ time: local(`${DAY}T07:59:00`) });
    await page.clock.pauseAt(start);
    await openApp(page, { debug: true });
    const root = await openDebugPanel(page, 'plan');
    const rows = root.getByTestId(DEBUG_HOOKS.plan).locator('[data-id]');
    await expect(rows).toHaveCount(PLAN_DAYS * 4);
    // ARCHITECTURE §6: id = YYYYMMDD * 10 + slot; the plan starts with today's 08:00 message.
    await expect(rows.first()).toHaveAttribute('data-id', '202612041');
    await expect(rows.last()).toHaveAttribute('data-id', planId(PLAN_DAYS - 1, 4));
    await runUntil(page, start, local(`${DAY}T08:01:00`));
    const morning = (await qaRecord(page)).notify[0];
    expect(morning?.category).toBe('morning');
    await expect(rows.first()).toContainText(morning?.body ?? '<none>');
  });
});

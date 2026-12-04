/**
 * Basic accessibility (owner: session 06): roles, names, keyboard focus, target size and the language
 * of the Vietnamese content (WCAG 2.2 AA: 1.3.1, 2.1.1, 2.4.3, 2.4.7, 2.5.8, 3.1.2, 4.1.2).
 */
import type { Locator, Page } from '@playwright/test';
import { TEST_IDS } from '../../src/contracts/index.ts';
import { DAY, FIXED_LINES, bubble, character, openApp } from './support/app';
import { openDebugPanel } from './support/debug';
import { expect, knownDefect, test } from './support/fixtures';
import { Gestures, requireZonePoint } from './support/gestures';
import { AREA_HOOKS, DEBUG_HOOKS } from './support/hooks';

const SHEETS = [
  { button: TEST_IDS.wardrobeButton, sheet: TEST_IDS.wardrobe, name: 'Wardrobe' },
  { button: TEST_IDS.settingsButton, sheet: TEST_IDS.settings, name: 'Settings' },
] as const;

/** The value of the nearest `lang` attribute. */
const language = (locator: Locator): Promise<string> =>
  locator.evaluate((element) => element.closest('[lang]')?.getAttribute('lang') ?? '');

/** Shows the first-run flow from the debug panel (on Android it runs at the first start). */
async function showOnboarding(page: Page): Promise<Locator> {
  const panel = await openDebugPanel(page, 'app');
  await panel.locator(DEBUG_HOOKS.action('onboarding')).click();
  const dialog = page.getByTestId(AREA_HOOKS.onboarding);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId(AREA_HOOKS.onboardingNext)).toBeEnabled();
  return dialog;
}

/** The `data-testid` of the focused element itself. */
const focusedTestId = (page: Page): Promise<string | null> =>
  page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null);

/** True when the focused element is inside the element with `testId`. */
const focusInside = (page: Page, testId: string): Promise<boolean> =>
  page.evaluate(
    (id) =>
      document.querySelector(`[data-testid="${id}"]`)?.contains(document.activeElement) ?? false,
    testId,
  );

async function tabTo(page: Page, target: Locator, maxTabs = 20): Promise<void> {
  for (let i = 0; i < maxTabs; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error('The control cannot be reached with the Tab key.');
}

test.describe('accessibility', () => {
  test('E-A11Y-01 landmarks, roles and names', async ({ page }) => {
    await openApp(page, { at: `${DAY}T19:30` });
    await expect(page.locator('html')).toHaveAttribute('lang', /^[a-z]{2}/);
    await expect(page.getByRole('main', { name: 'Sleep Reminder' })).toBeVisible();
    const actions = page.getByRole('navigation', { name: 'Actions' });
    await expect(actions.getByRole('button', { name: 'Wardrobe' })).toBeVisible();
    await expect(actions.getByRole('button', { name: 'Settings' })).toBeVisible();
    await expect(character(page)).toHaveAttribute('role', 'img');
    await expect(character(page)).toHaveAccessibleName(/\S/);
    await expect(bubble(page)).toHaveAttribute('role', 'status');
    for (const { button, sheet, name } of SHEETS) {
      await page.getByTestId(button).click();
      const dialog = page.getByRole('dialog', { name });
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute('aria-modal', 'true');
      await expect(dialog).toHaveAttribute('data-testid', sheet);
      await expect(dialog.getByRole('button', { name: /close/i })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
  });

  test('E-A11Y-02 the toolbar works with the keyboard and focus is visible', async ({ page }) => {
    await openApp(page, { at: `${DAY}T19:30` });
    for (const { button, sheet } of SHEETS) {
      const trigger = page.getByTestId(button);
      await tabTo(page, trigger);
      const outline = await trigger.evaluate((element) => {
        const style = getComputedStyle(element);
        return style.outlineStyle === 'none' ? 0 : parseFloat(style.outlineWidth);
      });
      expect(outline, `${button}: visible focus outline (px)`).toBeGreaterThanOrEqual(2);
      await page.keyboard.press('Enter');
      await expect(page.getByTestId(sheet)).toBeVisible();
      expect(await focusInside(page, sheet), 'focus moves into the dialog').toBe(true);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId(sheet)).toBeHidden();
    }
  });

  test('E-A11Y-03 closing a dialog returns the focus to the button that opened it', async ({
    page,
  }) => {
    // Regression guard for QA-002 (fixed in 3537a6e).
    await openApp(page, { at: `${DAY}T19:30` });
    for (const { button, sheet } of SHEETS) {
      const trigger = page.getByTestId(button);
      await tabTo(page, trigger);
      await page.keyboard.press('Enter');
      await expect(page.getByTestId(sheet)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId(sheet)).toBeHidden();
      expect(await focusedTestId(page), `focus after closing ${sheet}`).toBe(button);
    }
  });

  test('E-A11Y-04 Tab stays inside an open dialog', async ({ page }) => {
    // Regression guard for QA-003 (fixed in d00123e).
    await openApp(page, { at: `${DAY}T19:30` });
    for (const { button, sheet } of SHEETS) {
      await page.getByTestId(button).click();
      await expect(page.getByTestId(sheet)).toBeVisible();
      for (let i = 0; i < 16; i++) {
        await page.keyboard.press('Tab');
        expect(await focusInside(page, sheet), `Tab #${i + 1} stays in ${sheet}`).toBe(true);
      }
      await page.keyboard.press('Escape');
    }
  });

  test('E-A11Y-05 touch targets are at least 24 × 24 px (44 recommended)', async ({ page }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    const small: string[] = [];
    const check = async (scope: Locator, what: string): Promise<void> => {
      for (const control of await scope.getByRole('button').all()) {
        if (!(await control.isVisible())) continue;
        const found = await control.boundingBox();
        const name = (await control.getAttribute('aria-label')) ?? (await control.textContent());
        if (!found) continue;
        expect(Math.min(found.width, found.height), `${what}: ${name}`).toBeGreaterThanOrEqual(24);
        if (Math.min(found.width, found.height) < 44) {
          small.push(
            `${what}: ${name?.trim()} ${Math.round(found.width)}×${Math.round(found.height)}`,
          );
        }
      }
    };
    await check(page.getByRole('navigation', { name: 'Actions' }), 'toolbar');
    for (const { button, sheet } of SHEETS) {
      await page.getByTestId(button).click();
      await check(page.getByTestId(sheet), sheet);
      await page.keyboard.press('Escape');
    }
    if (small.length > 0) {
      test.info().annotations.push({ type: 'below 44 px', description: small.join('; ') });
    }
  });

  test('E-A11Y-06 the Vietnamese lines and notifications are marked lang="vi"', async ({
    page,
  }) => {
    // Regression guard for QA-004 (fixed in fe20fe1).
    await openApp(page, { at: `${DAY}T19:30` });
    const gestures = await Gestures.attach(page);
    await gestures.tap(await requireZonePoint(page, 'body'));
    await expect(bubble(page)).toHaveText(FIXED_LINES.evening);
    expect(await language(bubble(page)), 'speech bubble').toMatch(/^vi\b/);

    await page.evaluate(() => {
      window.dispatchEvent(
        new CustomEvent('sr:notify', {
          detail: {
            title: 'Sleep Reminder',
            body: 'Bé bi cưng iu của anh ơi đặt đồ ăn nè',
            category: 'lunch',
          },
        }),
      );
    });
    const body = page.getByTestId(TEST_IDS.toast).first().getByText('Bé bi cưng iu');
    expect(await language(body), 'notification text').toMatch(/^vi\b/);
  });

  test('E-A11Y-07 the first-run flow takes the focus and keeps it from step to step', async ({
    page,
  }) => {
    knownDefect(
      'QA-007',
      '05, onboarding: focus() runs while the button is still disabled, so the focus stays outside.',
    );
    await openApp(page, { at: `${DAY}T19:30` });
    const dialog = await showOnboarding(page);
    const inside = (): Promise<boolean> => focusInside(page, AREA_HOOKS.onboarding);
    await expect.poll(inside, { message: 'focus moves into the dialog when it opens' }).toBe(true);
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveAttribute('data-step', '2');
    await expect.poll(inside, { message: 'focus stays in the dialog on step 2' }).toBe(true);
    // "Not now" leads to a step without that button: the focus must not vanish with it.
    await dialog.getByTestId(AREA_HOOKS.onboardingSkip).focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveAttribute('data-step', '3');
    await expect.poll(inside, { message: 'focus stays in the dialog on step 3' }).toBe(true);
  });

  test('E-A11Y-08 Tab never reaches the controls behind the first-run dialog', async ({ page }) => {
    knownDefect(
      'QA-008',
      '05, onboarding: Tab reaches the toolbar and the debug panel behind the modal dialog.',
    );
    await openApp(page, { at: `${DAY}T19:30` });
    const dialog = await showOnboarding(page);
    await dialog.getByTestId(AREA_HOOKS.onboardingNext).focus();
    // Inside the dialog, or out of the page (a background made `inert`): both keep the dialog modal.
    const escaped = (): Promise<string | null> =>
      page.evaluate((id) => {
        const active = document.activeElement;
        const root = document.querySelector(`[data-testid="${id}"]`);
        if (!active || active === document.body || root?.contains(active)) return null;
        return active.getAttribute('data-testid') ?? active.tagName.toLowerCase();
      }, AREA_HOOKS.onboarding);
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      expect(await escaped(), `${key} reaches a control behind the dialog`).toBeNull();
    }
  });

  test('E-A11Y-09 the diary value "khò khò" is marked lang="vi"', async ({ page }) => {
    knownDefect('QA-009', '05, diary: the value inherits lang="en".');
    await openApp(page, { at: `${DAY}T09:00` });
    const panel = await openDebugPanel(page, 'diary');
    await panel.locator(DEBUG_HOOKS.preset('asleep-2310')).click();
    await expect(panel.getByTestId(DEBUG_HOOKS.diaryEntries)).toContainText('23:10');
    await panel.locator('summary').first().click();
    await page.getByTestId(TEST_IDS.settingsButton).click();
    await page.getByTestId(AREA_HOOKS.openDiary).click();
    const value = page.getByTestId(TEST_IDS.diary).getByText('khò khò');
    await expect(value).toBeVisible();
    expect(await language(value), 'diary value').toMatch(/^vi\b/);
  });
});

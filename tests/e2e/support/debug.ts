/** Driving the debug panel of the web preview (owner: session 06). */
import { expect, type Locator, type Page } from '@playwright/test';
import { TEST_IDS } from '../../../src/contracts/index.ts';
import { DEBUG_HOOKS } from './hooks';

export type DebugTab = 'time' | 'plan' | 'diary' | 'app';

/** Opens the collapsed panel (a `<details>` element) on `tab` and returns it. */
export async function openDebugPanel(page: Page, tab: DebugTab = 'time'): Promise<Locator> {
  const root = page.getByTestId(TEST_IDS.debugPanel);
  await expect(root).toBeVisible();
  if (!(await root.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await root.locator('summary').first().click();
  }
  await root.locator(DEBUG_HOOKS.tab(tab)).click();
  await expect(root.locator(DEBUG_HOOKS.tab(tab))).toHaveAttribute('aria-selected', 'true');
  return root;
}

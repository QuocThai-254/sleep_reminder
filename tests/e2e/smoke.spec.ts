import { expect, test } from '@playwright/test';

const SEED = '0123456789abcdef0123456789abcdef';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost']);
const NETWORK_PROTOCOLS = new Set(['http:', 'https:', 'ws:', 'wss:']);

test.describe('smoke', () => {
  test('loads and renders the scene of the current time', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByTestId('stage')).toHaveAttribute(
      'data-scene',
      /^(sleep|wake-up|morning|lunch|afternoon|evening|night-chill)$/,
    );
    await expect(page.getByTestId('character')).toBeVisible();
  });

  test('tapping the character shows the scene line; no external requests', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (NETWORK_PROTOCOLS.has(url.protocol) && !LOCAL_HOSTS.has(url.hostname)) {
        external.push(request.url());
      }
    });

    await page.goto(`./?debug=1&at=2026-12-04T19:00&seed=${SEED}`);
    const stage = page.getByTestId('stage');
    await expect(stage).toHaveAttribute('data-scene', 'evening');
    await expect(stage).toHaveAttribute('data-location', 'night-food-street');

    // The idle animation never stops moving the zone, so skip Playwright's "stable" wait.
    await page.getByTestId('character').locator('[data-zone="body"]').tap({ force: true });
    const bubble = page.getByTestId('bubble');
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveText('có người thật kế bên ròi còn tìm tui chi pè');

    await page.waitForLoadState('networkidle');
    expect(external).toEqual([]);
  });
});

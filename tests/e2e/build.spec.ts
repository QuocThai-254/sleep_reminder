/**
 * Android build target (owner: session 06): PROJECT AC8.2 and ARCHITECTURE §5.1, §12 — the debug
 * panel and the debug URL parameters never ship in the Android build. The build goes to a temporary
 * folder outside the repository and is served through `page.route`, so no second server is needed.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEST_IDS } from '../../src/contracts/index.ts';
import { DAY, SEED, expectScene, local } from './support/app';
import { expect, test } from './support/fixtures';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
/** Same host as the preview server, port 1: every request is answered by `page.route`. */
const ORIGIN = 'http://127.0.0.1:1';
const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

test.describe('Android build target', () => {
  test.describe.configure({ mode: 'serial' });
  let out = '';

  test.beforeAll(() => {
    test.setTimeout(120_000); // about 20 s with the painted art under the full parallel run
    out = mkdtempSync(join(tmpdir(), 'sr-qa-android-'));
    execFileSync(
      process.execPath,
      [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', out, '--emptyOutDir'],
      { cwd: ROOT, env: { ...process.env, VITE_TARGET: 'android' }, stdio: 'pipe' },
    );
  });

  test.afterAll(() => {
    if (out) rmSync(out, { recursive: true, force: true });
  });

  test('E-BLD-01 the Android build contains no debug panel', () => {
    const files = readdirSync(out, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name));
    expect(files.some((file) => file.endsWith('index.html'))).toBe(true);
    const debugFiles = files.filter((file) => /(^|[\\/])debug-[^\\/]*\.(js|css)$/.test(file));
    expect(debugFiles, 'debug chunks').toEqual([]);
    const withPanel = files.filter((file) => readFileSync(file, 'utf8').includes('sr-debug'));
    expect(withPanel, 'files with debug-panel code').toEqual([]);
  });

  test('E-BLD-02 the Android build ignores the debug URL parameters', async ({ page }) => {
    await page.route(`${ORIGIN}/**`, async (route) => {
      const { pathname } = new URL(route.request().url());
      const file = resolve(
        out,
        `.${decodeURIComponent(pathname === '/' ? '/index.html' : pathname)}`,
      );
      if (!file.startsWith(out + sep) || !existsSync(file)) {
        await route.fulfill({ status: 404, body: '' });
        return;
      }
      await route.fulfill({
        body: readFileSync(file),
        contentType: TYPES[extname(file)] ?? 'application/octet-stream',
      });
    });
    await page.clock.install({ time: local(`${DAY}T10:58:30`) });
    await page.goto(`${ORIGIN}/?debug=1&at=${DAY}T19:30&speed=600&seed=${SEED}`);
    await expectScene(page, 'morning'); // the device time, not `at`
    await expect(page.getByTestId(TEST_IDS.debugPanel)).toHaveCount(0);
    await page.waitForTimeout(3_000); // ×600 would reach 11:28 (lunch) by now
    await expectScene(page, 'morning');
  });
});

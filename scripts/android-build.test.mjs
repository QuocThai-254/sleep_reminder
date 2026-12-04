// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { WEB_ONLY_PUBLIC_FILES, withoutWebAppLinks } from '../vite.config.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VITE = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const WEB_APP_LINK = /<link\b[^>]*\brel="(?:icon|apple-touch-icon|manifest)"/;
const dirs = [];

afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

/** Builds the app for `target` with the real Vite CLI into a temporary folder; returns the folder. */
function buildFor(target) {
  const outDir = mkdtempSync(join(tmpdir(), `sr-build-${target}-`));
  dirs.push(outDir);
  const result = spawnSync(
    process.execPath,
    [VITE, 'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'error'],
    { cwd: ROOT, encoding: 'utf8', env: { ...process.env, VITE_TARGET: target } },
  );
  expect(result.status, result.stderr).toBe(0);
  return outDir;
}

describe('Android web build (VITE_TARGET=android)', () => {
  it('drops only the favicon, iOS icon and manifest links from index.html', () => {
    const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
    const stripped = withoutWebAppLinks(html);
    expect(html).toMatch(WEB_APP_LINK);
    expect(stripped).not.toMatch(WEB_APP_LINK);
    const removed = html.split('\n').filter((line) => !stripped.split('\n').includes(line));
    expect(removed.map((line) => line.trim())).toEqual([
      '<link rel="icon" type="image/png" sizes="192x192" href="./icons/icon-192.png" />',
      '<link rel="apple-touch-icon" href="./icons/icon-maskable-512.png" />',
      '<link rel="manifest" href="./manifest.webmanifest" />',
    ]);
  });

  it('leaves the web icons and the manifest out of the APK assets', { timeout: 120_000 }, () => {
    const out = buildFor('android');
    for (const name of WEB_ONLY_PUBLIC_FILES) expect(existsSync(join(out, name)), name).toBe(false);
    // The rest of public/ still ships: the font licence and the service worker.
    expect(existsSync(join(out, 'licenses', 'nunito-OFL.txt'))).toBe(true);
    expect(existsSync(join(out, 'sw.js'))).toBe(true);
    const html = readFileSync(join(out, 'index.html'), 'utf8');
    expect(html).not.toMatch(WEB_APP_LINK);
    expect(html).toMatch(/<script type="module" crossorigin src="\.\/assets\/index-[\w-]+\.js">/);
  });

  it('keeps them in the web build', { timeout: 120_000 }, () => {
    const out = buildFor('web');
    for (const name of WEB_ONLY_PUBLIC_FILES) expect(existsSync(join(out, name)), name).toBe(true);
    expect(readFileSync(join(out, 'index.html'), 'utf8')).toMatch(WEB_APP_LINK);
  });
});

/**
 * Static checks of the shipped code (owner: session 06), run with the e2e suite: ARCHITECTURE §10
 * (no dynamic HTML, no eval, no network APIs), PROJECT AC9.1/AC9.4 (Android manifest and Capacitor
 * config, once they exist) and AGENTS.md §10 (licences). No browser is needed.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, notLanded, test } from './support/fixtures';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

function walk(dir: string, accept: (path: string) => boolean): string[] {
  const absolute = join(ROOT, dir);
  if (!existsSync(absolute)) return [];
  return readdirSync(absolute, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter(accept)
    .sort();
}

/** App code that ships: TypeScript sources (not tests), public files and the host page. */
const shippedFiles = (): string[] => [
  ...walk('src', (path) => path.endsWith('.ts') && !path.endsWith('.test.ts')),
  ...walk('public', (path) => /\.(js|html|webmanifest|json)$/.test(path)),
  'index.html',
];

/** Source without comments (URLs keep their `//`). */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

interface Rule {
  id: string;
  pattern: RegExp;
}

function findings(
  rules: readonly Rule[],
  allow: readonly { file: string; rule: string }[],
): string[] {
  const found: string[] = [];
  for (const file of shippedFiles()) {
    const lines = stripComments(readFileSync(join(ROOT, file), 'utf8')).split(/\r?\n/);
    lines.forEach((line, index) => {
      for (const rule of rules) {
        if (!rule.pattern.test(line)) continue;
        if (allow.some((entry) => entry.file === file && entry.rule === rule.id)) continue;
        found.push(`${file}:${index + 1} ${rule.id}`);
      }
    });
  }
  return found;
}

const ALLOWED_LICENCES = ['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Apache-2.0'];
/** Fonts and art may also use these when ATTRIBUTIONS.md lists them (PROJECT §6). */
const ASSET_LICENCES = ['OFL-1.1', 'CC0-1.0'];

/** True when an SPDX expression allows use under one of the `allowed` licences. */
function permitted(license: string | undefined, allowed: readonly string[]): boolean {
  if (!license) return false;
  const alternatives = license.replace(/[()]/g, '').split(/\s+OR\s+/);
  return alternatives.some((alternative) =>
    alternative.split(/\s+AND\s+/).every((part) => allowed.includes(part.trim())),
  );
}

interface LockEntry {
  version?: string;
  license?: string;
  dev?: boolean;
  devOptional?: boolean;
}

test.describe('static checks', () => {
  test('E-STA-01 no dynamic HTML, eval or string timers in shipped code', () => {
    const rules: Rule[] = [
      { id: 'innerHTML', pattern: /\.(inner|outer)HTML\s*\+?=/ },
      { id: 'insertAdjacentHTML', pattern: /insertAdjacentHTML\s*\(/ },
      { id: 'setHTMLUnsafe', pattern: /setHTMLUnsafe\s*\(/ },
      { id: 'document.write', pattern: /document\.write(ln)?\s*\(/ },
      { id: 'eval', pattern: /(^|[^\w.])eval\s*\(/ },
      { id: 'new Function', pattern: /new\s+Function\s*\(/ },
      { id: 'string timer', pattern: /set(Timeout|Interval)\s*\(\s*['"`]/ },
      { id: 'createContextualFragment', pattern: /createContextualFragment\s*\(/ },
    ];
    // Reviewed exceptions: { file, rule, reason }.
    const allow: { file: string; rule: string }[] = [];
    expect(findings(rules, allow)).toEqual([]);
  });

  test('E-STA-02 no network APIs and no external URLs in shipped code', () => {
    const rules: Rule[] = [
      { id: 'fetch', pattern: /(^|[^\w.])fetch\s*\(/ },
      { id: 'XMLHttpRequest', pattern: /XMLHttpRequest/ },
      { id: 'WebSocket', pattern: /new\s+WebSocket\s*\(/ },
      { id: 'EventSource', pattern: /new\s+EventSource\s*\(/ },
      { id: 'sendBeacon', pattern: /sendBeacon\s*\(/ },
      { id: 'importScripts', pattern: /importScripts\s*\(/ },
      {
        id: 'external URL',
        pattern: /\b(https?|wss?):\/\/(?!www\.w3\.org\/(2000\/svg|1999\/xlink)\b)/,
      },
    ];
    const allow: { file: string; rule: string }[] = [];
    expect(findings(rules, allow)).toEqual([]);
  });

  test('E-STA-03 Android manifest: only the permitted permissions, no backup, nothing exported', () => {
    const manifestPath = join(ROOT, 'android/app/src/main/AndroidManifest.xml');
    if (!existsSync(manifestPath)) notLanded('T43 (05): no Android project yet.');
    const manifest = readFileSync(manifestPath, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    // `tools:node="remove"` entries strip what a library would merge in; they request nothing.
    const isRemoval = (tag: string): boolean => /\btools:node="remove(All)?"/.test(tag);
    const nameOf = (tag: string): string =>
      (/android:name="([^"]+)"/.exec(tag)?.[1] ?? tag).replace(/^android\.permission\./, '');
    const tags = [...manifest.matchAll(/<uses-permission[^>]*>/g)].map((match) => match[0]);
    const requested = tags.filter((tag) => !isRemoval(tag)).map(nameOf);
    const removed = tags.filter(isRemoval).map(nameOf);
    const allowed = [
      'POST_NOTIFICATIONS',
      'USE_EXACT_ALARM',
      'SCHEDULE_EXACT_ALARM',
      'RECEIVE_BOOT_COMPLETED',
      'WAKE_LOCK',
      'PACKAGE_USAGE_STATS',
      // Supervisor decision 2026-12-04: haptics (AC4.4) need it in the WebView; AC9.4 lists it.
      'VIBRATE',
    ];
    expect(
      requested.filter((name) => !allowed.includes(name)),
      'permissions outside AC9.4',
    ).toEqual([]);
    expect(requested, 'ADR-006: no INTERNET permission').not.toContain('INTERNET');
    expect(
      removed,
      'ADR-006: INTERNET removed explicitly, so no library can merge it in',
    ).toContain('INTERNET');
    expect(manifest).toMatch(/android:allowBackup="false"/);
    expect(manifest).not.toMatch(/android:usesCleartextTraffic="true"/);
    const exported = [...manifest.matchAll(/<(activity|service|receiver|provider)\b[^>]*>/g)]
      .map((match) => match[0])
      .filter((tag) => !isRemoval(tag) && /android:exported="true"/.test(tag));
    expect(exported.length, 'only the launcher activity is exported').toBeLessThanOrEqual(1);
  });

  test('E-STA-04 Capacitor config: app id, name and web folder (AC9.1)', () => {
    const configPath = join(ROOT, 'capacitor.config.ts');
    if (!existsSync(configPath)) notLanded('T43 (05): no Capacitor config yet.');
    const config = readFileSync(configPath, 'utf8');
    expect(config).toMatch(/appId:\s*['"]io\.github\.quocthai254\.sleepreminder['"]/);
    expect(config).toMatch(/appName:\s*['"]Sleep Reminder['"]/);
    expect(config).toMatch(/webDir:\s*['"]dist['"]/);
  });

  test('E-STA-06 the dev and preview servers bind to 127.0.0.1 only (AGENTS.md §9)', () => {
    const config = readFileSync(join(ROOT, 'vite.config.ts'), 'utf8');
    for (const server of ['server', 'preview']) {
      expect(config, `${server}.host`).toMatch(
        new RegExp(`\\b${server}:\\s*\\{[^}]*host:\\s*['"]127\\.0\\.0\\.1['"]`),
      );
    }
    expect(config, 'no other host').not.toMatch(/host:\s*(true|['"](0\.0\.0\.0|::)['"])/);
  });

  test('E-STA-05 dependency licences: MIT-compatible code; OFL/CC0 fonts and art only with attribution', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8')) as {
      packages: Record<string, LockEntry>;
    };
    const entry = (name: string): LockEntry => lock.packages[`node_modules/${name}`] ?? {};
    const attributions = readFileSync(join(ROOT, 'ATTRIBUTIONS.md'), 'utf8');
    /** Code licences always; font and art licences only for packages listed in ATTRIBUTIONS.md. */
    const acceptable = (name: string, license: string | undefined): boolean =>
      permitted(license, ALLOWED_LICENCES) ||
      (attributions.includes(name) && permitted(license, [...ALLOWED_LICENCES, ...ASSET_LICENCES]));
    const direct = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ];
    const badDirect = direct
      .filter((name) => !acceptable(name, entry(name).license))
      .map((name) => `${name} (${entry(name).license ?? 'no licence'})`);
    expect(badDirect, 'direct dependencies').toEqual([]);

    const shipped = Object.entries(lock.packages)
      .filter(([path, value]) => path !== '' && !value.dev && !value.devOptional)
      .map(([path, value]) => [path.replace(/^.*node_modules\//, ''), value] as const);
    const badShipped = shipped
      .filter(([name, value]) => !acceptable(name, value.license))
      .map(([name, value]) => `${name} (${value.license ?? 'none'})`);
    expect(badShipped, 'production dependencies').toEqual([]);
  });
});

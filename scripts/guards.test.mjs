// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  DENYLIST_RULES,
  checkLockfile,
  checkNpmrc,
  checkSizeBudgets,
  gitignoreMatcher,
  isKeystorePath,
  parseLocalRules,
  redact,
  scanText,
  sizeReport,
} from './lib/guards.mjs';

// Bad inputs are assembled at run time so that this file never contains them literally.
const j = (...parts) => parts.join('');
const rulesHit = (text, rules = DENYLIST_RULES) =>
  scanText('sample.txt', text, rules).map((v) => v.rule);

describe('denylist rules', () => {
  it.each([
    ['private-key', j('-----BEGIN ', 'OPENSSH PRIVATE', ' KEY-----')],
    ['github-token', j('token: gh', 'p_', 'a1'.repeat(18))],
    ['npm-token', j('np', 'm_', 'B2'.repeat(18))],
    ['aws-access-key', j('AK', 'IA', 'ABCDEFGHIJKLMNOP')],
    ['jwt', j('ey', 'J', 'a'.repeat(12), '.ey', 'J', 'b'.repeat(12), '.', 'c'.repeat(12))],
    ['npm-credential', j('//host/:_auth', 'Token=abc')],
    ['npm-registry-override', j('regis', 'try=https://host.test/')],
    ['private-registry', j('https://host.test/org/', '_packaging/feed/npm/')],
    ['secret-assignment', j('pass', 'word = "', 'x'.repeat(16), '"')],
    ['windows-user-path', j('C:', '\\', 'Users', '\\', 'someone', '\\', 'project')],
    ['windows-user-path', j('"D:', '\\\\', 'Users', '\\\\', 'someone"')],
    ['unix-home-path', j('cd /', 'home', '/someone/project')],
    ['unix-home-path', j('open /', 'Users', '/someone/Desktop')],
    ['email', j('someone', '@', 'mail.test')],
    ['email', j('someone', '@', 'github.com')],
  ])('flags %s', (rule, text) => {
    expect(rulesHit(text)).toContain(rule);
  });

  it('allows noreply and example.com addresses, package specs and plain code', () => {
    const clean = [
      j('Co-authored-by: Bot <12345+someone', '@', 'users.noreply.github.com>'),
      j('GitHub <noreply', '@', 'github.com>'),
      j('contact: someone', '@', 'example.com'),
      '"@capacitor/core": "8.6.3", vite@8.4.0, @media (min-width: 600px)',
      'const token = clock.now(); // tokens and passwords are words, not secrets',
      'http://127.0.0.1:5173/?debug=1&at=2026-12-04T19:00',
    ].join('\n');
    expect(scanText('clean.txt', clean, DENYLIST_RULES)).toEqual([]);
  });

  it('never prints matched text', () => {
    const token = j('gh', 'p_', 'Z9'.repeat(18));
    const [finding] = scanText('x.txt', `a\n  ${token}`, DENYLIST_RULES);
    expect(finding).toMatchObject({ line: 2, column: 3, rule: 'github-token' });
    expect(finding?.sample).toBe('*** (40 chars)');
  });

  it('reads .denylist.local: one case-insensitive regex per line, comments and blanks skipped', () => {
    const { rules, errors } = parseLocalRules('# local terms\n\nfoo-?corp\n(unclosed\n', 'main');
    expect(rulesHit('Made by FOOCORP', rules)).toEqual(['main:3']);
    // An invalid pattern is reported by line only: the engine's message would repeat it.
    expect(errors).toEqual(['main:4: invalid regular expression in .denylist.local']);
  });

  it('redacts private terms in printed paths', () => {
    const { rules } = parseLocalRules('foo-?corp\n');
    expect(redact('docs/FooCorp/notes-foo-corp.md', rules)).toBe('docs/***/notes-***.md');
    expect(redact('src/main.ts', [...DENYLIST_RULES, ...rules])).toBe('src/main.ts');
  });

  it('recognises keystore files', () => {
    expect(isKeystorePath('android/app/release.jks')).toBe(true);
    expect(isKeystorePath('upload.keystore')).toBe(true);
    expect(isKeystorePath('src/keystore.ts')).toBe(false);
  });

  it('applies .gitignore patterns when there is no git metadata (archive snapshot)', () => {
    const ignored = gitignoreMatcher(
      '# comment\nnode_modules/\ndist/\n.denylist.local\n.env*\n*.log\nandroid/app/build/\n*.jks\n!keep.log\n',
    );
    expect(ignored('node_modules', true)).toBe(true);
    expect(ignored('packages/a/node_modules', true)).toBe(true);
    expect(ignored('dist', true)).toBe(true);
    expect(ignored('dist', false)).toBe(false);
    expect(ignored('.denylist.local', false)).toBe(true);
    expect(ignored('.env.production', false)).toBe(true);
    expect(ignored('logs/npm-debug.log', false)).toBe(true);
    expect(ignored('keep.log', false)).toBe(false);
    expect(ignored('android/app/build', true)).toBe(true);
    expect(ignored('other/android/app/build', true)).toBe(false);
    expect(ignored('release.jks', false)).toBe(true);
    expect(ignored('src/main.ts', false)).toBe(false);
    expect(ignored('docs', true)).toBe(false);
  });
});

describe('lockfile guard', () => {
  const lock = (pkg) =>
    JSON.stringify({ lockfileVersion: 3, packages: { '': {}, 'node_modules/x': pkg } });

  it('accepts a lockfile without resolved fields; funding URLs are fine', () => {
    expect(
      checkLockfile(lock({ version: '1.0.0', funding: { url: 'https://github.com/sponsors/x' } })),
    ).toEqual([]);
  });

  it('flags resolved fields and registry URLs', () => {
    const tarball = j('https://registry.', 'npmjs.org/x/-/x-1.0.0.tgz');
    expect(checkLockfile(lock({ version: '1.0.0', resolved: tarball }))).toEqual([
      'packages.node_modules/x.resolved: "resolved" field',
    ]);
    expect(checkLockfile(lock({ funding: { url: tarball } }))).toEqual([
      'packages.node_modules/x.funding.url: registry URL',
    ]);
    expect(checkLockfile(lock({ homepage: 'https://host.test/x' }))).toEqual([
      'packages.node_modules/x.homepage: URL outside funding metadata',
    ]);
  });

  it('requires .npmrc to omit registry URLs from the lockfile', () => {
    expect(checkNpmrc('save-exact=true\nomit-lockfile-registry-resolved=true\n')).toEqual([]);
    expect(checkNpmrc('save-exact=true\n')).toHaveLength(1);
  });
});

describe('size budgets', () => {
  const filled = (kb) => Buffer.alloc(Math.round(kb * 1024), 1);
  const noise = (kb) => randomBytes(Math.round(kb * 1024));
  const images = (count, kb, ext = 'webp') =>
    Array.from({ length: count }, (_, i) => ({
      path: `art/i${i}.${ext}`,
      bytes: Buffer.alloc(Math.round(kb * 1024), i + 1), // distinct content per image
    }));

  it('splits code (raw and gzip) from images (as stored)', () => {
    const report = sizeReport([
      { path: 'assets/b.js', bytes: filled(1) },
      { path: 'assets/a.woff2', bytes: noise(2) },
      { path: 'art/bg.webp', bytes: noise(3) },
      { path: 'icon.svg', bytes: filled(1) },
    ]);
    expect(report.code.rows.map((row) => row.path)).toEqual(['assets/a.woff2', 'assets/b.js']);
    expect(report.images.rows.map((row) => row.path)).toEqual(['art/bg.webp', 'icon.svg']);
    expect(report.code.raw).toBe(3 * 1024);
    expect(report.code.gzip).toBeGreaterThan(2 * 1024); // the font does not compress
    expect(report.images.raw).toBe(4 * 1024);
  });

  it('allows 150 KB gzip of code, 350 KB per image and 6 MB of images', () => {
    const fits = sizeReport([{ path: 'a.js', bytes: noise(149) }, ...images(17, 350)]);
    expect(checkSizeBudgets(fits)).toEqual([]);
    const over = sizeReport([
      { path: 'a.js', bytes: noise(151) },
      { path: 'big.webp', bytes: filled(351) },
      ...images(17, 350, 'png'),
    ]);
    expect(checkSizeBudgets(over)).toEqual([
      expect.stringMatching(/^code: 151\.\d\d KB gzip > 150 KB$/),
      'big.webp: 351.00 KB > 350 KB per image',
      'images: 6.15 MB > 6 MB in total',
    ]);
  });

  it('counts committed art the build does not use yet, each image once by content', () => {
    const sprite = noise(3);
    const report = sizeReport(
      [
        { path: 'assets/index.js', bytes: filled(1) },
        { path: 'assets/stand-a1b2.webp', bytes: sprite },
      ],
      [
        { path: 'src/assets/character/stand.webp', bytes: sprite },
        { path: 'src/assets/character/cook.webp', bytes: noise(2) },
        { path: 'src/assets/character/sit-laptop.webp', bytes: noise(1) },
        { path: 'src/assets/character/sprites.json', bytes: filled(5) },
      ],
    );
    expect(report.images.rows.map(({ path, built }) => [path, built])).toEqual([
      ['assets/stand-a1b2.webp', true],
      ['src/assets/character/cook.webp', false],
      ['src/assets/character/sit-laptop.webp', false],
    ]);
    expect(report.images.raw).toBe(6 * 1024);
    expect(report.code.rows.map((row) => row.path)).toEqual(['assets/index.js']);

    const twice = noise(2);
    const duplicates = sizeReport(
      [],
      [
        { path: 'src/assets/b.webp', bytes: twice },
        { path: 'src/assets/a.webp', bytes: twice },
      ],
    );
    expect(duplicates.images.rows.map((row) => row.path)).toEqual(['src/assets/a.webp']);
  });

  it('applies the image budgets to committed art that is not in the build yet', () => {
    const report = sizeReport(
      [{ path: 'assets/index.js', bytes: filled(1) }],
      [{ path: 'src/assets/scenes/office.webp', bytes: filled(351) }, ...images(17, 350)],
    );
    expect(checkSizeBudgets(report)).toEqual([
      'src/assets/scenes/office.webp: 351.00 KB > 350 KB per image',
      'images: 6.15 MB > 6 MB in total',
    ]);
  });
});

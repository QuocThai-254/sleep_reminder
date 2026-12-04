// @vitest-environment node
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEBUG_CERTIFICATE_DN,
  SIGNING_VARIABLES,
  checkReleaseSigning,
  createMaskingWriter,
  gradleReleaseEnv,
  isDebugCertificate,
  isInside,
  maskSecrets,
  newestVersion,
  readSignatureReport,
  signingSecrets,
  withoutSigning,
} from './lib/android.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = join(ROOT, 'scripts', 'android.mjs');
const windows = process.platform === 'win32';

/** Distinctive values: none of them may ever appear in a message or in the script's output. */
const SECRETS = {
  ANDROID_KEYSTORE_PASSWORD: 'store-Pa55-7f3a91c2',
  ANDROID_KEY_ALIAS: 'alias-c41d9e',
  ANDROID_KEY_PASSWORD: 'key-Pa55-b82e44d0',
};

const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'sr-release-'));
  dirs.push(dir);
  return dir;
};

/** A keystore-like file in a temporary folder, outside every git working tree. */
function keystoreOutside(dir = tempDir()) {
  const file = join(dir, 'release.jks');
  writeFileSync(file, 'not a real keystore');
  return file;
}

const signingEnv = (keystore) => ({ ...SECRETS, ANDROID_KEYSTORE_FILE: keystore });

/** Every spelling of `path` that must stay hidden, lower-cased for a case-free comparison. */
const spellings = (path) =>
  [path, path.replaceAll('\\', '/'), realpathSync.native(path)].map((p) => p.toLowerCase());

function expectNoSecret(text, keystore) {
  for (const value of Object.values(SECRETS)) expect(text).not.toContain(value);
  for (const path of keystore ? spellings(keystore) : []) {
    expect(text.toLowerCase()).not.toContain(path);
  }
}

describe('checkReleaseSigning', () => {
  it('accepts an absolute keystore file outside every git working tree', () => {
    const keystore = keystoreOutside();
    expect(checkReleaseSigning(signingEnv(keystore), ROOT)).toEqual({ problems: [], keystore });
  });

  it('names every missing variable', () => {
    expect(checkReleaseSigning({}, ROOT)).toEqual({
      problems: SIGNING_VARIABLES.map((name) => `${name} is not set.`),
      keystore: null,
    });
    const env = signingEnv(keystoreOutside());
    delete env.ANDROID_KEY_ALIAS;
    expect(checkReleaseSigning({ ...env, ANDROID_KEY_PASSWORD: '' }, ROOT).problems).toEqual([
      'ANDROID_KEY_ALIAS is not set.',
      'ANDROID_KEY_PASSWORD is not set.',
    ]);
  });

  it('refuses a relative path, a folder and a missing file', () => {
    const dir = tempDir();
    const problems = (file) => checkReleaseSigning(signingEnv(file), ROOT).problems;
    expect(problems(join('keys', 'release.jks'))).toEqual([
      'ANDROID_KEYSTORE_FILE must be an absolute path.',
    ]);
    expect(problems(dir)).toEqual(['ANDROID_KEYSTORE_FILE is not an existing file.']);
    expect(problems(join(dir, 'missing.jks'))).toEqual([
      'ANDROID_KEYSTORE_FILE is not an existing file.',
    ]);
  });

  it('refuses a keystore inside this repository, however the path is written', () => {
    const inside = [join(ROOT, 'package.json'), join(ROOT, 'android', '..', 'package.json')];
    if (windows) inside.push(join(ROOT.toUpperCase(), 'PACKAGE.JSON'));
    for (const file of inside) {
      expect(checkReleaseSigning(signingEnv(file), ROOT)).toEqual({
        problems: [
          'ANDROID_KEYSTORE_FILE is inside this repository: keep the keystore outside it.',
        ],
        keystore: null,
      });
    }
  });

  it('refuses a link from outside that leads into this repository', () => {
    const link = join(tempDir(), 'checkout');
    // A junction needs no extra rights on Windows; elsewhere the type is ignored (a folder link).
    symlinkSync(ROOT, link, 'junction');
    try {
      expect(checkReleaseSigning(signingEnv(join(link, 'package.json')), ROOT).problems).toEqual([
        'ANDROID_KEYSTORE_FILE is inside this repository: keep the keystore outside it.',
      ]);
    } finally {
      // Remove the link itself before the folder is cleaned up, so nothing can reach the checkout.
      unlinkSync(link);
    }
  });

  it('refuses a keystore inside any other git working tree (repository or linked worktree)', () => {
    for (const marker of ['folder', 'file']) {
      const tree = tempDir();
      if (marker === 'folder') mkdirSync(join(tree, '.git'));
      else writeFileSync(join(tree, '.git'), 'gitdir: elsewhere\n');
      mkdirSync(join(tree, 'keys'));
      expect(
        checkReleaseSigning(signingEnv(keystoreOutside(join(tree, 'keys'))), ROOT).problems,
      ).toEqual([
        'ANDROID_KEYSTORE_FILE is inside a git working tree: keep the keystore outside every repository.',
      ]);
    }
  });

  it('never puts a value or the keystore path into a message', () => {
    const dir = tempDir();
    const keystore = keystoreOutside(dir);
    const cases = [
      signingEnv(keystore),
      signingEnv(join(dir, 'missing.jks')),
      signingEnv(dir),
      signingEnv('relative.jks'),
      signingEnv(join(ROOT, 'package.json')),
    ];
    for (const env of cases) {
      const text = checkReleaseSigning(env, ROOT).problems.join('\n');
      expectNoSecret(text, keystore);
      expect(text).not.toContain(dir);
    }
  });
});

describe('isInside', () => {
  it('tells a folder named like ".." apart from the parent folder', () => {
    expect(isInside(ROOT, join(ROOT, '..folder', 'x'))).toBe(true);
    expect(isInside(ROOT, join(ROOT, '..', 'x'))).toBe(false);
    expect(isInside(ROOT, ROOT)).toBe(true);
  });
});

describe('environments of the release steps', () => {
  it('keeps the signing variables away from the steps that do not sign, in any letter case', () => {
    const env = { PATH: 'p', ...SECRETS, ANDROID_KEYSTORE_FILE: 'k', android_key_password: 'x' };
    expect(withoutSigning(env)).toEqual({ PATH: 'p' });
  });

  it('gives Gradle each signing variable once, the absolute keystore path and UTF-8 output', () => {
    const env = { PATH: 'p', ...SECRETS, android_keystore_file: 'k', GRADLE_OPTS: '-Xmx1g' };
    const gradleEnv = gradleReleaseEnv(env, 'ABSOLUTE');
    const names = Object.keys(gradleEnv).map((name) => name.toUpperCase());
    expect(names.filter((name) => SIGNING_VARIABLES.includes(name)).sort()).toEqual(
      [...SIGNING_VARIABLES].sort(),
    );
    expect(gradleEnv).toMatchObject({
      ...SECRETS,
      ANDROID_KEYSTORE_FILE: 'ABSOLUTE',
      GRADLE_OPTS: '-Xmx1g -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8',
    });
  });
});

describe('maskSecrets', () => {
  const keystore = windows ? 'C:\\Keys\\Phím khóa\\release.jks' : '/srv/keys/Phím khóa/release.jks';

  it('masks the keystore path in any letter case and with either separator', () => {
    const secrets = { values: [], paths: [keystore, keystore.replaceAll('\\', '/')] };
    const printed = `Failed to read key from store "${keystore.toUpperCase()}" and ${keystore.replaceAll('\\', '/')}`;
    expect(maskSecrets(printed, secrets)).toBe('Failed to read key from store "***" and ***');
  });

  it('masks values exactly, the longest first, and leaves values shorter than 3 characters', () => {
    const secrets = { values: ['release', 'release-2026', 'ab'], paths: [] };
    expect(maskSecrets('key release-2026, alias release, Release task, ab', secrets)).toBe(
      'key ***, alias ***, Release task, ab',
    );
  });

  it('treats the characters of a secret literally', () => {
    expect(maskSecrets('p.a$s(1)* and pXa$s(1)*', { values: ['p.a$s(1)*'] })).toBe(
      '*** and pXa$s(1)*',
    );
  });

  it('masks a secret split across chunks of the output and shows the last unfinished line', () => {
    const shown = [];
    const writer = createMaskingWriter((text) => shown.push(text), { values: ['alias-c41d9e'] });
    for (const chunk of [
      'Failed to read key ali',
      'as-c41d9e from store\nnext ',
      'line alias-c4',
      '1d9e',
    ])
      writer.push(chunk);
    writer.end();
    expect(shown.join('')).toBe('Failed to read key *** from store\nnext line ***');
  });

  it('lists the passwords, the alias and every spelling of the keystore path', () => {
    const file = keystoreOutside();
    const { values, paths } = signingSecrets(signingEnv(file), file);
    expect(values).toEqual(Object.values(SECRETS));
    expect(paths).toEqual(expect.arrayContaining([file, file.replaceAll('\\', '/')]));
    expect(paths).toContain(realpathSync.native(file));
  });
});

describe('newestVersion', () => {
  it('compares build-tools versions by number, a release after its candidates', () => {
    expect(newestVersion(['9.0.0', '35.0.0', '36.0.0-rc4', '36.0.0', 'notes'])).toBe('36.0.0');
    expect(newestVersion(['36.0.0-rc2', '36.0.0-rc10', '35.0.1'])).toBe('36.0.0-rc10');
    expect(newestVersion(['debian', ''])).toBeNull();
  });
});

describe('readSignatureReport', () => {
  it('reads the verified schemes, the signers and the warnings of apksigner', () => {
    const text = [
      'Verifies',
      'Verified using v1 scheme (JAR signing): false',
      'Verified using v2 scheme (APK Signature Scheme v2): true',
      'Verified using v3 scheme (APK Signature Scheme v3): true',
      'Verified using v3.1 scheme (APK Signature Scheme v3.1): false',
      'Number of signers: 1',
      `Signer #1 certificate DN: ${DEBUG_CERTIFICATE_DN}`,
      'Signer #1 certificate SHA-256 digest: 0a1b2c',
      'Signer #1 certificate SHA-1 digest: ffff',
      'WARNING: META-INF/x.version not protected by signature.',
      '',
    ].join('\r\n');
    expect(readSignatureReport(text)).toEqual({
      schemes: ['v2', 'v3'],
      signers: [{ dn: DEBUG_CERTIFICATE_DN, sha256: '0a1b2c' }],
      warnings: 1,
    });
  });

  it('recognises the Android debug certificate in any order, spacing or case', () => {
    for (const dn of [
      DEBUG_CERTIFICATE_DN,
      'CN=Android Debug,O=Android,C=US',
      'C=US, O=Android, CN=Android Debug',
      'cn = android debug, o = android, c = us',
    ]) {
      expect(isDebugCertificate(dn)).toBe(true);
    }
    expect(isDebugCertificate('CN=Sleep Reminder, O=Android, C=US')).toBe(false);
    expect(isDebugCertificate(null)).toBe(false);
  });
});

describe('npm run android:release (scripts/android.mjs release)', () => {
  /**
   * Runs the script. By default the toolchain can never build (empty JAVA_HOME), so no test reaches
   * the real build; `overrides` replace variables and `binDir` goes first in PATH.
   */
  function release(args, overrides, binDir) {
    const empty = tempDir();
    const env = {
      ...withoutSigning(process.env),
      JAVA_HOME: empty,
      ANDROID_HOME: empty,
      ...overrides,
    };
    delete env.ANDROID_SDK_ROOT;
    if (binDir) {
      const pathName = Object.keys(env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH';
      env[pathName] = `${binDir}${delimiter}${env[pathName] ?? ''}`;
    }
    const result = spawnSync(process.execPath, [SCRIPT, ...args], {
      cwd: ROOT,
      encoding: 'utf8',
      env,
      timeout: 30_000,
    });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  }

  it('refuses extra arguments without echoing them', () => {
    const { status, output } = release(['release', SECRETS.ANDROID_KEYSTORE_PASSWORD], {});
    expect(status).toBe(2);
    expect(output.trim()).toBe('Usage: node scripts/android.mjs sync|build|release');
  });

  it('names the missing variables and stops before any build', () => {
    const { status, output } = release(['release'], {});
    expect(status).toBe(1);
    for (const name of SIGNING_VARIABLES) expect(output).toContain(`${name} is not set.`);
    expect(output).not.toContain('> npm run build');
  });

  it('refuses a keystore inside the repository and shows no value and no path', () => {
    const keystore = join(ROOT, 'package.json');
    const { status, output } = release(['release'], signingEnv(keystore));
    expect(status).toBe(1);
    expect(output).toContain('ANDROID_KEYSTORE_FILE is inside this repository');
    expectNoSecret(output, keystore);
  });

  it('checks the toolchain after accepted signing variables, without showing them', () => {
    const keystore = keystoreOutside();
    const { status, output } = release(['release'], signingEnv(keystore));
    expect(status).toBe(1);
    expect(output).toContain('the Android toolchain is not ready');
    expect(output).not.toContain('release signing');
    expect(output).not.toContain('> npm run build');
    expectNoSecret(output, keystore);
  });

  it('gives the web build none of the signing variables', () => {
    const tools = tempDir();
    // A JDK 21 and an SDK with apksigner pass the checks; a stand-in npm records its environment
    // and stops the script, so neither the real web build nor Gradle runs.
    const jdk = join(tools, 'jdk');
    mkdirSync(join(jdk, 'bin'), { recursive: true });
    writeFileSync(join(jdk, 'bin', windows ? 'java.exe' : 'java'), '');
    writeFileSync(join(jdk, 'release'), 'JAVA_VERSION="21.0.13"\n');
    const sdk = join(tools, 'sdk');
    mkdirSync(join(sdk, 'build-tools', '36.0.0', 'lib'), { recursive: true });
    writeFileSync(join(sdk, 'build-tools', '36.0.0', 'lib', 'apksigner.jar'), '');
    const bin = join(tools, 'bin');
    mkdirSync(bin);
    if (windows) {
      writeFileSync(join(bin, 'npm.cmd'), '@echo off\r\nset > "%SR_ENV_DUMP%"\r\nexit /b 3\r\n');
    } else {
      writeFileSync(join(bin, 'npm'), '#!/bin/sh\nenv > "$SR_ENV_DUMP"\nexit 3\n', { mode: 0o755 });
    }
    const dump = join(tools, 'npm-env.txt');
    const keystore = keystoreOutside();
    const { status, output } = release(
      ['release'],
      { ...signingEnv(keystore), JAVA_HOME: jdk, ANDROID_HOME: sdk, SR_ENV_DUMP: dump },
      bin,
    );
    expect(status, output).toBe(3);
    expect(output).toContain('> npm run build (VITE_TARGET=android)');
    const names = readFileSync(dump, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.split('=')[0].toUpperCase());
    expect(names).toContain('VITE_TARGET');
    for (const name of SIGNING_VARIABLES) expect(names).not.toContain(name);
    expectNoSecret(output, keystore);
  });
});

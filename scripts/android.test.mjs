import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkAndroidToolchain, jdkMajorVersion } from './lib/android.mjs';

const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'sr-android-'));
  dirs.push(dir);
  return dir;
};

/** A folder that looks like a JDK of the given version (bin/java and a release file). */
function fakeJdk(version) {
  const home = tempDir();
  mkdirSync(join(home, 'bin'));
  writeFileSync(join(home, 'bin', 'java'), '');
  writeFileSync(join(home, 'release'), `IMPLEMENTOR="Test"\nJAVA_VERSION="${version}"\n`);
  return home;
}

describe('jdkMajorVersion', () => {
  it('reads current and legacy version strings', () => {
    expect(jdkMajorVersion('JAVA_VERSION="21.0.13.1"')).toBe(21);
    expect(jdkMajorVersion('JAVA_VERSION="22-ea"')).toBe(22);
    expect(jdkMajorVersion('JAVA_VERSION="1.8.0_292"')).toBe(8);
    expect(jdkMajorVersion('IMPLEMENTOR="Test"')).toBeNull();
  });
});

describe('checkAndroidToolchain', () => {
  it('accepts a JDK 21 in JAVA_HOME and an SDK folder in ANDROID_HOME or ANDROID_SDK_ROOT', () => {
    const jdk = fakeJdk('21.0.13.1');
    const sdk = tempDir();
    expect(checkAndroidToolchain({ JAVA_HOME: jdk, ANDROID_HOME: sdk })).toEqual([]);
    expect(checkAndroidToolchain({ JAVA_HOME: jdk, ANDROID_SDK_ROOT: sdk })).toEqual([]);
  });

  it('names both variables when they are missing', () => {
    const problems = checkAndroidToolchain({});
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/^JAVA_HOME is not set/);
    expect(problems[1]).toMatch(/^ANDROID_HOME is not set/);
  });

  it('rejects an older JDK, a folder without bin/java and a missing SDK folder', () => {
    const sdk = tempDir();
    expect(checkAndroidToolchain({ JAVA_HOME: fakeJdk('17.0.2'), ANDROID_HOME: sdk })).toEqual([
      expect.stringMatching(/is JDK 17: Capacitor 8 needs JDK 21 or newer\.$/),
    ]);
    expect(checkAndroidToolchain({ JAVA_HOME: tempDir(), ANDROID_HOME: sdk })).toEqual([
      expect.stringMatching(/has no bin\/java/),
    ]);
    expect(
      checkAndroidToolchain({ JAVA_HOME: fakeJdk('21'), ANDROID_HOME: join(sdk, 'missing') }),
    ).toEqual([expect.stringMatching(/^ANDROID_HOME \(.+\) is not a folder/)]);
  });
});

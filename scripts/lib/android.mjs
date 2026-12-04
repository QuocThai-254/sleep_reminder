import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Oldest JDK that Capacitor 8 and its Android Gradle plugin accept. */
export const MIN_JDK = 21;

/**
 * Major version from the text of a JDK `release` file: `JAVA_VERSION="21.0.5"` is 21, the legacy
 * `JAVA_VERSION="1.8.0_292"` is 8. `null` when the file has no readable version.
 */
export function jdkMajorVersion(releaseText) {
  const match = /^JAVA_VERSION="([^"]+)"/m.exec(releaseText);
  if (!match) return null;
  const parts = match[1].split(/[.+_-]/);
  const major = Number(parts[0] === '1' ? parts[1] : parts[0]);
  return Number.isInteger(major) && major > 0 ? major : null;
}

const isDirectory = (path) => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

/**
 * What stops Gradle from building the APK, read only from the environment: `JAVA_HOME` (a JDK 21 or newer)
 * and `ANDROID_HOME` (or the older `ANDROID_SDK_ROOT`). Empty when the toolchain looks ready.
 */
export function checkAndroidToolchain(env) {
  const problems = [];

  const javaHome = env.JAVA_HOME;
  if (!javaHome) {
    problems.push('JAVA_HOME is not set: install JDK 21 and set JAVA_HOME to its folder.');
  } else if (!['java', 'java.exe'].some((name) => existsSync(join(javaHome, 'bin', name)))) {
    problems.push(`JAVA_HOME (${javaHome}) has no bin/java: set it to the folder of a JDK 21.`);
  } else {
    const release = join(javaHome, 'release');
    const major = existsSync(release) ? jdkMajorVersion(readFileSync(release, 'utf8')) : null;
    if (major !== null && major < MIN_JDK) {
      problems.push(
        `JAVA_HOME (${javaHome}) is JDK ${major}: Capacitor 8 needs JDK ${MIN_JDK} or newer.`,
      );
    }
  }

  const sdkVariable = env.ANDROID_HOME
    ? 'ANDROID_HOME'
    : env.ANDROID_SDK_ROOT
      ? 'ANDROID_SDK_ROOT'
      : null;
  if (!sdkVariable) {
    problems.push(
      'ANDROID_HOME is not set: install the Android SDK and set ANDROID_HOME to its folder.',
    );
  } else if (!isDirectory(env[sdkVariable])) {
    problems.push(
      `${sdkVariable} (${env[sdkVariable]}) is not a folder: set it to the Android SDK folder.`,
    );
  }
  return problems;
}

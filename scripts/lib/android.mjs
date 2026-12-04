import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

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

// ---------------------------------------------------------------- release signing

/** The release signing data, read only from these variables (android/app/build.gradle reads the same). */
export const SIGNING_VARIABLES = Object.freeze([
  'ANDROID_KEYSTORE_FILE',
  'ANDROID_KEYSTORE_PASSWORD',
  'ANDROID_KEY_ALIAS',
  'ANDROID_KEY_PASSWORD',
]);

/** Largest release APK (PROJECT AC9.2), in MB of 1024 × 1024 bytes. */
export const APK_BUDGET_MB = 15;

/** Certificate name of APKs signed with the Android debug key. */
export const DEBUG_CERTIFICATE_DN = 'CN=Android Debug, O=Android, C=US';

/** Whether a certificate name is the Android debug certificate's, in any order, spacing or case. */
export function isDebugCertificate(dn) {
  const normalize = (name) =>
    name
      .split(',')
      .map((part) =>
        part
          .trim()
          .replace(/\s*=\s*/, '=')
          .toLowerCase(),
      )
      .sort()
      .join(',');
  return typeof dn === 'string' && normalize(dn) === normalize(DEBUG_CERTIFICATE_DN);
}

const isFile = (path) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

/** `child` is `parent` or lies inside it (letter case is ignored on Windows, like its file system). */
export function isInside(parent, child) {
  const path = relative(parent, child);
  return path === '' || (path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path));
}

/** Whether `dir` or a folder above it holds `.git`: a repository or a linked worktree. */
function inGitWorkTree(dir) {
  for (let current = dir; ; current = dirname(current)) {
    if (existsSync(join(current, '.git'))) return true;
    if (dirname(current) === current) return false;
  }
}

/**
 * Checks the release signing variables of `env`. Messages name a variable, never its value. The keystore
 * must be an existing file outside `root` (this checkout) and outside every git working tree, both by its
 * path and by where it really is (links followed). `keystore` is its absolute path when all is well.
 */
export function checkReleaseSigning(env, root) {
  const problems = SIGNING_VARIABLES.filter((name) => !env[name]).map(
    (name) => `${name} is not set.`,
  );
  const given = env.ANDROID_KEYSTORE_FILE;
  let keystore = null;
  if (given && !isAbsolute(given)) {
    problems.push('ANDROID_KEYSTORE_FILE must be an absolute path.');
  } else if (given && !isFile(resolve(given))) {
    problems.push('ANDROID_KEYSTORE_FILE is not an existing file.');
  } else if (given) {
    const path = resolve(given);
    const real = realpathSync.native(path);
    const checkout = realpathSync.native(root);
    if ([path, real].some((p) => isInside(root, p) || isInside(checkout, p))) {
      problems.push(
        'ANDROID_KEYSTORE_FILE is inside this repository: keep the keystore outside it.',
      );
    } else if (inGitWorkTree(dirname(path)) || inGitWorkTree(dirname(real))) {
      problems.push(
        'ANDROID_KEYSTORE_FILE is inside a git working tree: keep the keystore outside every repository.',
      );
    } else {
      keystore = path;
    }
  }
  return { problems, keystore: problems.length === 0 ? keystore : null };
}

/** A copy of `env` without the signing variables (in any letter case), for the steps that do not sign. */
export function withoutSigning(env) {
  return Object.fromEntries(
    Object.entries(env).filter(([name]) => !SIGNING_VARIABLES.includes(name.toUpperCase())),
  );
}

/**
 * The environment of the signing Gradle run: each signing variable once, under its own name, with the
 * keystore's absolute path. Gradle prints in UTF-8, so a path with non-ASCII letters is masked too.
 */
export function gradleReleaseEnv(env, keystore) {
  return {
    ...withoutSigning(env),
    ANDROID_KEYSTORE_FILE: keystore,
    ANDROID_KEYSTORE_PASSWORD: env.ANDROID_KEYSTORE_PASSWORD,
    ANDROID_KEY_ALIAS: env.ANDROID_KEY_ALIAS,
    ANDROID_KEY_PASSWORD: env.ANDROID_KEY_PASSWORD,
    GRADLE_OPTS: [env.GRADLE_OPTS, '-Dstdout.encoding=UTF-8', '-Dstderr.encoding=UTF-8']
      .filter(Boolean)
      .join(' '),
  };
}

/**
 * What the release output must never show: the passwords and the alias (matched exactly) and the
 * keystore path as given, resolved and real, with either separator (matched in any letter case).
 */
export function signingSecrets(env, keystore) {
  const paths = [env.ANDROID_KEYSTORE_FILE, keystore, keystore && realpathSync.native(keystore)]
    .filter(Boolean)
    .flatMap((path) => [path, path.replaceAll('\\', '/'), path.replaceAll('/', '\\')]);
  const values = [env.ANDROID_KEYSTORE_PASSWORD, env.ANDROID_KEY_ALIAS, env.ANDROID_KEY_PASSWORD];
  return { values: values.filter(Boolean), paths };
}

/** Values shorter than this stay visible: masking them would hide ordinary words of the output. */
export const MIN_MASKED_LENGTH = 3;
export const MASK = '***';

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const anyOf = (texts, flags) =>
  new RegExp(
    [...new Set(texts)]
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp)
      .join('|'),
    flags,
  );

/** Replaces every secret in `text` with `***`: paths in any letter case, values exactly. */
export function maskSecrets(text, { values = [], paths = [] }) {
  let masked = text;
  const usablePaths = paths.filter((path) => path.length > 0);
  if (usablePaths.length > 0) masked = masked.replace(anyOf(usablePaths, 'giu'), MASK);
  const usableValues = values.filter((value) => value.length >= MIN_MASKED_LENGTH);
  if (usableValues.length > 0) masked = masked.replace(anyOf(usableValues, 'gu'), MASK);
  return masked;
}

/**
 * Masks the secrets in a child's output before `write` shows it. Text is held back until the end of its
 * line, so a secret split across two chunks is masked too; `end()` shows what is left.
 */
export function createMaskingWriter(write, secrets) {
  let pending = '';
  return {
    push(chunk) {
      pending += chunk;
      const end = pending.lastIndexOf('\n');
      if (end < 0) return;
      write(maskSecrets(pending.slice(0, end + 1), secrets));
      pending = pending.slice(end + 1);
    },
    end() {
      if (pending) write(maskSecrets(pending, secrets));
      pending = '';
    },
  };
}

/** The newest version among folder names such as `35.0.0` or `36.0.0-rc1`; null when there is none. */
export function newestVersion(names) {
  const versions = names.flatMap((name) => {
    const match = /^(\d+(?:\.\d+)*)(?:-(.+))?$/.exec(name);
    return match ? [{ name, numbers: match[1].split('.').map(Number), pre: match[2] ?? null }] : [];
  });
  const compare = (a, b) => {
    for (let i = 0; i < Math.max(a.numbers.length, b.numbers.length); i += 1) {
      const difference = (a.numbers[i] ?? 0) - (b.numbers[i] ?? 0);
      if (difference !== 0) return difference;
    }
    if (a.pre === b.pre) return 0;
    if (a.pre === null) return 1;
    if (b.pre === null) return -1;
    return a.pre.localeCompare(b.pre, 'en', { numeric: true });
  };
  return versions.sort(compare).at(-1)?.name ?? null;
}

/**
 * Reads the output of `apksigner verify --verbose --print-certs`: the schemes that verified, each
 * signer's certificate name (checked, never shown) and SHA-256 digest, and the number of warnings.
 */
export function readSignatureReport(text) {
  const lines = text.split(/\r?\n/);
  const schemes = lines.flatMap(
    (line) => /^Verified using (v[\d.]+) scheme \(.*\): true$/.exec(line)?.slice(1, 2) ?? [],
  );
  const signers = new Map();
  for (const line of lines) {
    const match = /^Signer #(\d+) certificate (DN|SHA-256 digest): (.+)$/.exec(line);
    if (!match) continue;
    const signer = signers.get(match[1]) ?? { dn: null, sha256: null };
    if (match[2] === 'DN') signer.dn = match[3].trim();
    else signer.sha256 = match[3].trim();
    signers.set(match[1], signer);
  }
  const warnings = lines.filter((line) => line.startsWith('WARNING:')).length;
  return { schemes, signers: [...signers.values()], warnings };
}

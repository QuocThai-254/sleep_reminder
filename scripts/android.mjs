/**
 * android:sync, android:build and android:release (ARCHITECTURE §12) on Windows, macOS and Linux.
 * - sync: build the web app for Android (VITE_TARGET=android) and copy it into the Capacitor project.
 * - build: check the toolchain, sync, then assemble the debug APK with Gradle.
 * - release: check the signing variables and the toolchain, sync, assemble the signed release APK,
 *   verify it with apksigner of the newest build-tools and print its path, size and SHA-256.
 * Gradle finds the JDK 21 through JAVA_HOME and the Android SDK through ANDROID_HOME; both come from the
 * environment and are never stored in the repository. The release keystore and its secrets come only
 * from ANDROID_KEYSTORE_FILE, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD:
 * never from arguments or files. Only the Gradle run receives them, its output is shown with them
 * masked, and this script never prints or stores them.
 * Usage: node scripts/android.mjs sync|build|release
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  APK_BUDGET_MB,
  checkAndroidToolchain,
  checkReleaseSigning,
  createMaskingWriter,
  gradleReleaseEnv,
  isDebugCertificate,
  maskSecrets,
  newestVersion,
  readSignatureReport,
  signingSecrets,
  withoutSigning,
} from './lib/android.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ANDROID_DIR = join(ROOT, 'android');
const CAPACITOR_CLI = join(ROOT, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor');
const APK = 'android/app/build/outputs/apk/debug/app-debug.apk';
const RELEASE_DIR = 'android/app/build/outputs/apk/release';
const RELEASE_APK = `${RELEASE_DIR}/app-release.apk`;
const STEPS = ['sync', 'build', 'release'];
const windows = process.platform === 'win32';

const step = process.argv[2];
if (process.argv.length !== 3 || !STEPS.includes(step)) {
  // The arguments are never echoed: a password typed as one must not reach the screen or a log.
  console.error('Usage: node scripts/android.mjs sync|build|release');
  process.exit(2);
}

function fail(message) {
  console.error(`android:${step} failed: ${message}`);
  process.exit(1);
}

const list = (title, problems) => [title, ...problems.map((p) => `  - ${p}`)].join('\n');

/** Runs one step with its output shown; stops with the step's exit code when it fails. */
function run(label, command, args, options = {}) {
  console.log(`\n> ${label}`);
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', ...options });
  if (result.error) fail(`${label} did not start (${result.error.message}).`);
  if (result.status !== 0) process.exit(result.status ?? 1);
}

/**
 * npm and gradlew.bat are batch files on Windows and run through cmd.exe. The words are fixed, so one
 * command line is safe (Node deprecates an argument list together with `shell: true`, DEP0190).
 */
const batch = (words) =>
  windows
    ? { command: words.join(' '), args: [], shell: true }
    : { command: words[0], args: words.slice(1), shell: false };

function runBatch(label, words, options = {}) {
  const { command, args, shell } = batch(words);
  run(label, command, args, { ...options, shell });
}

/** Like `runBatch`, with the child's output shown line by line and the secrets masked. */
function runBatchMasked(label, words, options, secrets) {
  console.log(`\n> ${label}`);
  const { command, args, shell } = batch(words);
  return new Promise((done) => {
    const child = spawn(command, args, {
      cwd: ROOT,
      ...options,
      shell,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const out = createMaskingWriter((text) => process.stdout.write(text), secrets);
    const err = createMaskingWriter((text) => process.stderr.write(text), secrets);
    child.stdout.setEncoding('utf8').on('data', (chunk) => out.push(chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk) => err.push(chunk));
    child.on('error', (error) => fail(`${label} did not start (${error.message}).`));
    child.on('close', (code) => {
      out.end();
      err.end();
      if (code !== 0) process.exit(code ?? 1);
      done();
    });
  });
}

/** apksigner of the newest build-tools that have it; null when the SDK has none. */
function findApksigner(env) {
  const buildTools = join(env.ANDROID_HOME || env.ANDROID_SDK_ROOT, 'build-tools');
  let names;
  try {
    names = readdirSync(buildTools);
  } catch {
    return null;
  }
  const version = newestVersion(
    names.filter((name) => existsSync(join(buildTools, name, 'lib', 'apksigner.jar'))),
  );
  return version ? { version, jar: join(buildTools, version, 'lib', 'apksigner.jar') } : null;
}

// Signing first: its messages name the variables, never their values.
let signing = null;
if (step === 'release') {
  const { problems, keystore } = checkReleaseSigning(process.env, ROOT);
  if (problems.length > 0) {
    fail(list('the release signing is not ready (values are never shown):', problems));
  }
  signing = { keystore, secrets: signingSecrets(process.env, keystore) };
}

let apksigner = null;
if (step !== 'sync') {
  const problems = checkAndroidToolchain(process.env);
  if (step === 'release' && problems.length === 0) {
    apksigner = findApksigner(process.env);
    if (!apksigner) {
      problems.push('the Android SDK has no build-tools with apksigner: install build-tools.');
    }
  }
  if (problems.length > 0) fail(list('the Android toolchain is not ready:', problems));
}

// Only the signing Gradle run receives the signing variables (like the release workflow, QA-014).
const env = withoutSigning(process.env);

runBatch('npm run build (VITE_TARGET=android)', ['npm', 'run', 'build'], {
  env: { ...env, VITE_TARGET: 'android' },
});

if (!existsSync(CAPACITOR_CLI)) fail('the Capacitor CLI is missing: run npm ci first.');
// The Capacitor CLI's telemetry is opt-out and runs only in an interactive terminal. Without a TTY on
// stdin and with CI set, it never prompts and never sends usage data (AGENTS.md §9: no analytics).
run('cap sync android', process.execPath, [CAPACITOR_CLI, 'sync', 'android'], {
  stdio: ['ignore', 'inherit', 'inherit'],
  env: { ...env, CI: '1' },
});

// --no-daemon: no Gradle process keeps running after the build (same as the android workflow).
const gradle = windows ? ['gradlew.bat'] : ['sh', 'gradlew'];

if (step === 'build') {
  runBatch('gradlew assembleDebug', [...gradle, '--no-daemon', 'assembleDebug'], {
    cwd: ANDROID_DIR,
    env,
  });
  const apk = join(ROOT, APK);
  if (!existsSync(apk)) fail(`Gradle finished but ${APK} is missing.`);
  console.log(`\nDebug APK: ${APK} (${(statSync(apk).size / 1024 / 1024).toFixed(2)} MB)`);
}

if (step === 'release') {
  // A release APK left by an earlier build must never be taken for this one.
  rmSync(join(ROOT, RELEASE_DIR), { recursive: true, force: true });
  await runBatchMasked(
    'gradlew assembleRelease',
    [...gradle, '--no-daemon', '--console=plain', 'assembleRelease'],
    { cwd: ANDROID_DIR, env: gradleReleaseEnv(process.env, signing.keystore) },
    signing.secrets,
  );
  const apk = join(ROOT, RELEASE_APK);
  if (!existsSync(apk)) {
    fail(
      existsSync(join(ROOT, RELEASE_DIR, 'app-release-unsigned.apk'))
        ? 'Gradle built an unsigned APK: android/app/build.gradle did not get the signing variables.'
        : `Gradle finished but ${RELEASE_APK} is missing.`,
    );
  }

  console.log(`\n> apksigner verify (build-tools ${apksigner.version})`);
  const java = join(process.env.JAVA_HOME, 'bin', windows ? 'java.exe' : 'java');
  const verify = spawnSync(
    java,
    ['-jar', apksigner.jar, 'verify', '--verbose', '--print-certs', apk],
    { cwd: ROOT, encoding: 'utf8', env },
  );
  if (verify.error) fail(`apksigner did not start (${verify.error.message}).`);
  if (verify.status !== 0) {
    process.stderr.write(maskSecrets(`${verify.stdout}${verify.stderr}`, signing.secrets));
    fail(`apksigner could not verify the signature of ${RELEASE_APK}.`);
  }
  // The certificate names are checked but not shown: they may hold the owner's name.
  const report = readSignatureReport(verify.stdout);
  if (report.signers.length === 0 || report.schemes.length === 0) {
    fail('apksigner reported no signer or no verified signature scheme.');
  }
  if (report.signers.some((signer) => isDebugCertificate(signer.dn))) {
    fail('the APK is signed with the Android debug certificate: use the release keystore.');
  }

  const megabytes = statSync(apk).size / 1024 / 1024;
  const sha256 = createHash('sha256').update(readFileSync(apk)).digest('hex');
  console.log(`\nRelease APK: ${RELEASE_APK}`);
  console.log(`  size        ${megabytes.toFixed(2)} MB (budget ${APK_BUDGET_MB} MB)`);
  console.log(`  SHA-256     ${sha256}`);
  console.log(`  signature   verified (${report.schemes.join(', ')})`);
  for (const signer of report.signers) console.log(`  certificate SHA-256 ${signer.sha256}`);
  if (report.warnings > 0) {
    console.log(
      `  apksigner   ${report.warnings} warning(s): apksigner verify --verbose lists them`,
    );
  }
  if (megabytes > APK_BUDGET_MB) {
    fail(`the APK is ${megabytes.toFixed(2)} MB, over the ${APK_BUDGET_MB} MB budget (AC9.2).`);
  }
}

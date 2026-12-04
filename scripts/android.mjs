/**
 * android:sync and android:build (ARCHITECTURE §12) on Windows, macOS and Linux.
 * - sync: build the web app for Android (VITE_TARGET=android) and copy it into the Capacitor project.
 * - build: check the toolchain, sync, then assemble the debug APK with Gradle.
 * Gradle finds the JDK 21 through JAVA_HOME and the Android SDK through ANDROID_HOME; both come from the
 * environment and are never stored in the repository.
 * Usage: node scripts/android.mjs sync|build
 */
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkAndroidToolchain } from './lib/android.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ANDROID_DIR = join(ROOT, 'android');
const CAPACITOR_CLI = join(ROOT, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor');
const APK = 'android/app/build/outputs/apk/debug/app-debug.apk';
const windows = process.platform === 'win32';

const step = process.argv[2];
if (process.argv.length !== 3 || (step !== 'sync' && step !== 'build')) {
  console.error('Usage: node scripts/android.mjs sync|build');
  process.exit(2);
}

function fail(message) {
  console.error(`android:${step} failed: ${message}`);
  process.exit(1);
}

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
function runBatch(label, words, options = {}) {
  if (windows) run(label, words.join(' '), [], { ...options, shell: true });
  else run(label, words[0], words.slice(1), options);
}

if (step === 'build') {
  const problems = checkAndroidToolchain(process.env);
  if (problems.length > 0) {
    fail(['the Android toolchain is not ready:', ...problems.map((p) => `  - ${p}`)].join('\n'));
  }
}

runBatch('npm run build (VITE_TARGET=android)', ['npm', 'run', 'build'], {
  env: { ...process.env, VITE_TARGET: 'android' },
});

if (!existsSync(CAPACITOR_CLI)) fail('the Capacitor CLI is missing: run npm ci first.');
// The Capacitor CLI's telemetry is opt-out and runs only in an interactive terminal. Without a TTY on
// stdin and with CI set, it never prompts and never sends usage data (AGENTS.md §9: no analytics).
run('cap sync android', process.execPath, [CAPACITOR_CLI, 'sync', 'android'], {
  stdio: ['ignore', 'inherit', 'inherit'],
  env: { ...process.env, CI: '1' },
});

if (step === 'build') {
  // --no-daemon: no Gradle process keeps running after the build (same as the android workflow).
  const gradle = windows ? ['gradlew.bat'] : ['sh', 'gradlew'];
  runBatch('gradlew assembleDebug', [...gradle, '--no-daemon', 'assembleDebug'], {
    cwd: ANDROID_DIR,
  });
  const apk = join(ROOT, APK);
  if (!existsSync(apk)) fail(`Gradle finished but ${APK} is missing.`);
  console.log(`\nDebug APK: ${APK} (${(statSync(apk).size / 1024 / 1024).toFixed(2)} MB)`);
}

# Sleep Reminder

A tiny, free, offline Android companion app. A chibi boy lives on the phone: his outfit, pose and
background follow the real time of day, he reacts when you poke him, and he sends cute Vietnamese
reminders to the Android notification bar at fixed moments of the day. No server, no account, no
background service, no cost.

The interface (buttons, labels, screens) is in English or Vietnamese and follows the device language;
the character's lines and the reminders are always the Vietnamese originals.

The app is a small TypeScript web app (Vite, no UI framework). The same build runs in the browser as a
web preview and inside Android through Capacitor. Notifications are scheduled locally by the OS; all
data stays on the device.

## Review locally

The web preview runs only on your own computer; it is not published anywhere. Both servers bind to
127.0.0.1 on a fixed port and stop with an error if the port is busy.

- Development server with live reload: `npm run dev`, then open http://127.0.0.1:5173/?debug=1
- Production build: `npm run build && npm run preview`, then open http://127.0.0.1:4173/
  (add `?debug=1` for the debug panel)
- Vietnamese interface: put Vietnamese first in the browser's preferred languages and reload.

Debug URL parameters (web preview only, never in the Android build):

- `?debug=1` shows the debug panel
- `&at=YYYY-MM-DDTHH:MM` starts at that local time, e.g. `?debug=1&at=2026-12-04T19:00`
- `&speed=N` runs the clock N times faster, e.g. `&speed=60`
- `&seed=<hex>` uses a fixed seed for this page load, so daily choices are reproducible

## Status

The foundation (gate G1) is done; the web app (G2) and the Android app (G3) are being built and
integrated. Gates, tasks and owners: [docs/PROGRESS.md](docs/PROGRESS.md).

## Development

Requires Node.js 24 or newer.

```sh
npm ci
npm run dev        # http://127.0.0.1:5173/
```

| Script                    | What it does                                                                                        |
| ------------------------- | --------------------------------------------------------------------------------------------------- |
| `npm run dev`             | Vite dev server on http://127.0.0.1:5173/                                                           |
| `npm run build`           | Production build into `dist/` (`VITE_TARGET=web` or `android`)                                      |
| `npm run preview`         | Serves `dist/` on http://127.0.0.1:4173/                                                            |
| `npm run lint`            | ESLint, including the rule that forbids reading the time directly                                   |
| `npm run format`          | Prettier (write); `npm run format:check` only checks                                                |
| `npm run typecheck`       | TypeScript, strict                                                                                  |
| `npm run test`            | Unit tests (Vitest + jsdom + fake-indexeddb)                                                        |
| `npm run e2e`             | End-to-end tests (Playwright, 390 × 844 touch viewport) on port 4173 or `E2E_PORT`                  |
| `npm run android:sync`    | Android build of the web app (`VITE_TARGET=android`), copied into the Capacitor project             |
| `npm run android:build`   | `android:sync`, then the debug APK (needs JDK 21 and the Android SDK, see below)                    |
| `npm run android:release` | `android:sync`, then the signed release APK, verified (signing key from the environment, see below) |
| `npm run check:denylist`  | No secrets, tokens, local paths, real e-mail addresses or keystores in files and commits            |
| `npm run check:lockfile`  | No registry URLs or `resolved` fields in `package-lock.json`                                        |
| `npm run check:size`      | Code ≤ 150 KB gzip; images (build and `src/assets`) ≤ 350 KB each and ≤ 6 MB in total               |
| `npm run verify`          | Lint, format check, typecheck, unit tests, build and all checks                                     |

Every change is validated with `npm ci && npm run verify && npm run e2e`.

`npm run e2e` always builds this checkout and serves it on http://127.0.0.1:4173/. It never reuses a
server that is already running there (it may belong to another worktree): if the port is busy, the run
fails. To use another port, set `E2E_PORT` (1024–65535), e.g. `E2E_PORT=4180 npm run e2e`, or in
PowerShell `$env:E2E_PORT = '4180'; npm run e2e`. Locally it runs at most 4 tests in parallel
(other worktrees and the Android emulator share the machine); CI keeps Playwright's default of half
the CPU cores. `npm run e2e -- --workers=N` overrides both.

`check:denylist` also scans the message and author/committer identity of every commit reachable from
`HEAD`, and applies private patterns (company, account, machine and host names) from an untracked
`.denylist.local`, one case-insensitive regex per line, in this checkout and in the main worktree, so
every linked worktree inherits the main checkout's list. Findings show the file or commit, line,
column and rule; matched text is never printed.

## Android app

`npm run android:sync` builds the web app for Android and copies it into the Capacitor project in
`android/`. `npm run android:build` does the same and then assembles the debug APK at
`android/app/build/outputs/apk/debug/app-debug.apk`. Both work on Windows, macOS and Linux.
The Android build (`VITE_TARGET=android`) leaves out the web-only files of `public/` (the web icons
and the web app manifest) and their links in `index.html`: inside the app, the launcher, splash and
notification icons are native resources in `android/`.

The APK build needs **JDK 21** and the **Android SDK** on your computer. Set `JAVA_HOME` to the JDK
folder and `ANDROID_HOME` to the SDK folder; the script checks both before it starts, and no path is
stored in the repository. The first build downloads Gradle and the Android libraries into
`GRADLE_USER_HOME` (default `~/.gradle`). The Capacitor CLI runs non-interactively, so it never asks
for or sends usage data. Installing the APK on a phone: [docs/USER_GUIDE.md](docs/USER_GUIDE.md).

### Signed release APK

`npm run android:release` builds the APK to install and share,
`android/app/build/outputs/apk/release/app-release.apk`, signed with your own release key. The key is
read only from four environment variables, never from arguments or files:

| Variable                    | Value                                                                      |
| --------------------------- | -------------------------------------------------------------------------- |
| `ANDROID_KEYSTORE_FILE`     | absolute path of the keystore, outside this repository and every other one |
| `ANDROID_KEYSTORE_PASSWORD` | password of the keystore                                                   |
| `ANDROID_KEY_ALIAS`         | alias of the key in the keystore                                           |
| `ANDROID_KEY_PASSWORD`      | password of the key (with keytool's default PKCS12 keystore: the same one) |

The script checks them before anything starts (its messages name a variable, never its value) and
runs the same toolchain checks as `android:build`. Only the Gradle run that signs receives them; the
web build, the Capacitor sync and `apksigner` never see them. The passwords never appear on screen, in
a log or in a file, and nothing of the keystore goes into the repository or the build output. On
screen, Gradle's output is shown with all four values masked as `***`; Gradle's own records (its task
history in `android/.gradle`, ignored by git, and after a failed signing its log in `GRADLE_USER_HOME`)
may keep the key alias and the keystore path, never a password. Afterwards the script verifies the
signature with `apksigner` of the newest build-tools, refuses an APK signed with the Android debug key
or larger than 15 MB, and prints the APK's path, size and SHA-256 and the SHA-256 of the signing
certificate.

Create the key once, outside the repository, and back it up together with its passwords: every update
of the app must be signed with the same key.

```sh
keytool -genkeypair -keystore <folder outside the repository>/sleep-reminder.jks -alias sleep-reminder -keyalg RSA -keysize 4096 -validity 10000
```

In PowerShell 7 the passwords can be typed without being shown or kept in the history; the variables
last until the terminal is closed (or `Remove-Item Env:ANDROID_KEY*`):

```powershell
$env:ANDROID_KEYSTORE_FILE = 'D:\keys\sleep-reminder.jks'
$env:ANDROID_KEY_ALIAS = 'sleep-reminder'
$env:ANDROID_KEYSTORE_PASSWORD = Read-Host -MaskInput 'Keystore password'
$env:ANDROID_KEY_PASSWORD = Read-Host -MaskInput 'Key password'
npm run android:release
```

## Documentation

- [AGENTS.md](AGENTS.md): rules for everyone working on the repository
- [docs/PROJECT.md](docs/PROJECT.md): vision, daily timeline, features and acceptance criteria
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): stack, contracts, algorithms and decisions
- [docs/PROGRESS.md](docs/PROGRESS.md): task board, gates, ownership and risks
- [docs/handoff/README.md](docs/handoff/README.md): how to continue the project
- [ATTRIBUTIONS.md](ATTRIBUTIONS.md): third-party art, fonts and sounds

## Privacy

The app makes no network requests and has no analytics. Settings, the outfit choice and the sleep
diary are stored only on the device.

# Sleep Reminder — Test plan

Owner: session 06 (QA & release). Every acceptance criterion (AC) of `docs/PROJECT.md` is traced here to unit tests
(owned by the area that owns the code), end-to-end tests (owned by 06, `tests/e2e/`) and manual Android device checks
(run by 06 with the owner's phone or an emulator). The validation procedure for each integration SHA is in
`docs/qa/README.md`. Statuses are as of `main` 5ebd274 (2026-12-06): release 1.0.1 (d241891), also published as
GitHub Release `v1.0.1`.

## 1. Scope and levels

| Level | Where | Owner | Runs |
|---|---|---|---|
| Unit | `src/**/*.test.ts`, `scripts/*.test.mjs` (Vitest + jsdom + fake-indexeddb) | area of the code | `npm run test` (inside `npm run verify`) |
| End to end | `tests/e2e/*.spec.ts` (Playwright, Edge locally, Chromium in CI) | 06 | `npm run e2e` |
| Static | `tests/e2e/static.spec.ts`, `build.spec.ts` (Node side) | 06 | `npm run e2e` |
| Guards | `check:denylist`, `check:lockfile`, `check:size` | 01 | `npm run verify` |
| Visual review | `tests/e2e/visual.spec.ts` screenshots, saved outside the repository | 06 + owner | `QA_SHOTS_DIR=… npx playwright test visual` |
| Performance | `E-MOT-04` (fps at 4× CPU throttling), `E-MOT-06` (cold start) | 06 | `node tests/e2e/perf-run.ts` (quiet check, E-MOT-04 three times with the median, E-MOT-06, load during the run). The perf gates run with the configured tracing on: its screencast captures every frame, which makes them stricter than a phone (supervisor decision, 2026-12-04) |
| Device | checklist §6 (Android phone or emulator) | 06 + owner | per APK, before G3 and G4 |
| Release | the signed APK, statically: identity, signature and certificate, badging, permissions, manifest, alignment, size, web assets against a fresh Android build of the SHA, privacy scan | 06 | per release candidate (QA README §3.10) |

### 1.1 Environment of the e2e suite
- Viewport 390 × 844, touch, mobile emulation (playwright.config.ts); time zone `Asia/Ho_Chi_Minh` (UTC+07:00, no daylight
  saving time) and locale `en-US` for every test (`tests/e2e/support/fixtures.ts`, also pinned in playwright.config.ts):
  the UI language follows the device language, so the suite runs as an English device and the language tests (§5.14)
  open a `vi-VN` context themselves.
- Time control: debug URL parameters (`?debug=1&at=YYYY-MM-DDTHH:MM&speed=N&seed=<hex>`, ARCHITECTURE §5.1) with the fixed
  seed `0123456789abcdef0123456789abcdef`, or Playwright's fake clock (`page.clock`) for speed-1 timing without waiting.
- Every test is guarded: it fails on a request to a host other than 127.0.0.1/localhost, a CSP violation, a page error or a
  `console.error`. In-page notifications are observed through the `sr:notify` event (ARCHITECTURE §5.1); haptics,
  browser notifications and permission prompts are recorded by spies, never shown.
- Input: real touch, pen and mouse events through the Chrome DevTools Protocol (`tests/e2e/support/gestures.ts`). Touch
  and pen events carry the time stamp of their place in the gesture (a 200 ms swipe is 200 ms for the app however long
  the dispatch takes on a busy machine; unstamped, it reached the app as a 5–18 s drag or a long press).
- Expected values (scene table, owner lines, sleep rule) are copied from PROJECT.md and ARCHITECTURE §7.4 into the tests,
  not imported from the implementation; only ids and test hooks come from `src/contracts/` and the areas' `data-testid`s.
- Data set-up through documented storage: the diary viewer tests write `SleepLogEntry` rows into the `sleep_log` store
  (ARCHITECTURE §8); the detection tests add synthetic screen events to the web preview's source (the
  `sr:synthetic-screen-events` sessionStorage key that the debug panel also fills) and reload, so `runSleepDiary` runs on
  start as on a phone in the morning; E-DIA-06 applies every sleep preset of the debug panel.
- The e2e server port is `E2E_PORT` (default 4173, playwright.config.ts); use another port when 4173 is busy.

### 1.2 Conventions
- Test ids: `E-<AREA>-NN` (e2e), `V-NN` (visual), `U<area>-NN` (unit, area 01–05), `M-<AREA>-NN` (device), `QA-NNN`
  (finding), `NC-NN` (negative control). E2E titles start with their id: `npx playwright test -g "E-SCN-03"`.
- `notLanded(reason)` marks a test of a feature that has not merged yet (Playwright `fixme`: skipped). `knownDefect(id, …)`
  marks a test that shows a reported defect (Playwright `fail`: expected to fail; it turns red when the defect is fixed so
  the marker is removed). `QA_STRICT=1` runs both kinds for real: failure evidence, and the list of pending tests that
  already pass after a merge.
- Status words: **active** (runs and passes), **pending Txx** (`notLanded` until the task merges), **defect QA-NNN**
  (`knownDefect`), **planned** (specified here; the test is written once the feature's first SHA lands), **exists** /
  **required** (unit test of the owning area), **manual**.

## 2. Owner decisions of 2026-12-04 (now in PROJECT.md)

| Id | Decision | Where | Tests |
|---|---|---|---|
| D1 | The web build is reviewed on localhost only; nothing is published | AC8.1, ADR-007 | E-STA-06, QA procedure |
| D2 | The stage fills portrait phones edge to edge (9:16 to 9:21, no bars); a 9:16 column only on wider screens | AC6.3 | E-LAY-01, E-LAY-04, E-LAY-05 |
| D3 | Wardrobe picks show only in the `stand` pose; special poses keep their outfit and the sheet says so | AC5.2, ADR-018 | E-WRD-02, E-WRD-04, E-WRD-09 |
| D4 | Sleep diary: first ≥ 20-minute phone-free stretch that covers 00:20 or starts before 08:00, never before 18:00 | AC7.1, ADR-015, ARCH §7.4 | U05-04, E-DIA-02 |
| D5 | Raster art (WebP sprites and backgrounds) animated in code; budgets: code ≤ 150 KB gzip, each image ≤ 350 KB, all images ≤ 6 MB, APK ≤ 15 MB | AC3.1, AC6.1, AC9.2, §6, ADR-017 | `check:size`, E-WRD-06, V-01, V-02, M-APK-01 |
| D6 | Outfits (owner request, later on 2026-12-04): áo dài removed, the date suit becomes `suit` without the rose and the tie, new `date-night`; still ten. A stored outfit choice with an id that no longer exists is dropped | AC5.1, AC5.2, ADR-021 (02: ef90080; guard: f320bd0) | E-WRD-01, E-WRD-06, E-WRD-08, V-02, U02-08, U01-11 |
| D7 | UI language switch English / Vietnamese: a control in Settings; the device language decides until the user chooses; character lines, notification texts, the app name and the debug panel unchanged | F12 (AC12.1–AC12.5), ADR-020 | E-LNG-01…E-LNG-09, V-03, U01-08…U01-10, U02-09, U03-04, U05-10, M-LNG-01, M-LNG-02 |

## 3. Traceability matrix

### F1 Scene engine
| AC | Checked | Unit (owner) | E2E | Device | Status |
|---|---|---|---|---|---|
| AC1.1 | scene of every minute; the 16 boundary minutes | U04-01, U04-02 exist (`src/core/schedule.test.ts`) | E-SCN-01 (8 times), E-SCN-02 (16 boundary minutes) | M-UI-01 | active |
| AC1.2 | switch within 5 s, no reload; re-check on visibility, resume, clock or time-zone change | U01-07 covered end to end | E-SCN-03 (00:20, 08:00, 21:00 at speed 1), E-SCN-04 (×60), E-SCN-05 (whole day, no flicker), E-SCN-06 (visibility) | M-NTF-08 | active |
| AC1.3 | lunch location per date and seed; afternoon rule | U04-04, U04-05 exist (`schedule.test.ts`) | E-SCN-07 (deterministic, afternoon rule), E-SCN-08 (varies by date; seed matters) | — | active |
| AC1.4 | kitchen ⇒ chef outfit with hat and cooking idle | U04-04 exists | E-SCN-01 lunch and E-SCN-08 (kitchen ⇒ `chef` + `cook`), V-01 | M-UI-01 | active (hooks) + visual |
| AC1.5 | live clock; lighting matches the scene | U03-02 required (T33) | E-SCN-09 (clock HH:MM advances; `scene-clock` `datetime`), E-SCN-01 (`data-lighting`) | M-UI-01 | active |

### F2 Notifications
| AC | Checked | Unit (owner) | E2E | Device | Status |
|---|---|---|---|---|---|
| AC2.1 | 08:00, 11:00, two afternoon in [13:00, 18:00) ≥ 60 min apart with different texts; nothing 18:00–08:00 | U04-11, U04-13 exist (`planner.test.ts`: every rule for a year, several seeds) | E-NTF-02 (one simulated day), E-NTF-03 (texts differ) | M-NTF-01 | active |
| AC2.2 | 3 × 50 messages; owner sentence #1 verbatim | U04-15 exists (`content.test.ts`: 50 per category, sentence #1, no duplicates, ≤ 120 characters, SHA-256 lock) | — | — | unit |
| AC2.3 | no-repeat cycle of 50; plan deterministic from (seed, date) | U04-12, U04-14 exist (`planner.test.ts`) | E-NTF-08 (plan = fired) | M-NTF-05 (idempotent re-sync) | active |
| AC2.4 | local exact allow-while-idle alarms; rolling 90 days; idempotent re-sync; restored after reboot | U05-07 exists (`src/platform/android/android.test.ts`) | E-NTF-08 (the plan shows 90 days) | M-NTF-01, M-NTF-02, M-NTF-05 | unit + E-NTF-08 + manual |
| AC2.5 | icon, title, full text (big text); tap opens the app | — | E-NTF-01 (web toast shows the full text) | M-NTF-01 | active (web) / manual |
| AC2.6 | POST_NOTIFICATIONS on 13+; USE_EXACT_ALARM; inexact fallback with a visible warning | U05-07 exists, U05-08 exists (warning) | E-STA-03 (manifest) | M-ONB-01, M-NTF-03, M-NTF-04 | E-STA-03 active; device manual |
| AC2.7 | web: plan in the debug panel; due item → toast, browser notification if permitted | U05-03 exists (`web-notifier.test.ts`, incl. ×600 without skips), U04-18 exists (`debug.test.ts`) | E-NTF-01, E-NTF-04, E-NTF-05, E-NTF-06, E-NTF-08 | — | active |
| AC2.8 | on/off switch per category | U05-08 exists (`settings.test.ts`), U04-03 exists | E-NTF-07, E-SET-02, E-SET-04 | M-NTF-06 | active |

### F3 Chibi character
| AC | Checked | Unit (owner) | E2E | Device | Status |
|---|---|---|---|---|---|
| AC3.1 | male chibi 20–25 in raster sprites animated in code (ADR-017); reference photo never committed | U02-06 required | V-02 (owner review), E-WRD-06 (images load, outfits differ) | M-UI-01 | visual review |
| AC3.2 | poses stand, sleepy, cook, sit-laptop, lie-sleep with their idles | U02-03 required (T21) | E-SCN-01 (`data-pose` per scene), V-01 | M-UI-01 | active (hooks) + visual |
| AC3.3 | ≥ 55 fps at 4× CPU throttling on 390 × 844; pauses while hidden | U02-05 required | E-MOT-04 (@perf), E-MOT-03 | M-UI-04, M-APK-03 | active (QA-016 fixed in d8f7cd4) |
| AC3.4 | reduced motion: smaller amplitudes, no large looping motion | U02-04 required | E-MOT-01 (stage nearly still), E-MOT-02 (reaction ≤ ½ of full motion) | M-UI-03 | active |

### F4 Touch interactions
| AC | Checked | Unit (owner) | E2E | Device | Status |
|---|---|---|---|---|---|
| AC4.1 | six zones; tap, double, triple, long press ≥ 600 ms, four swipes, shake | U02-01 required (T23) | E-INT-01 (every visible zone), E-INT-02 (every gesture), E-INT-04 | M-UI-02 | active |
| AC4.2 | ≥ 12 reactions, each ≤ 2.5 s and interruptible, ≥ 3 lines each | U04-16, U04-17 exist (`content.test.ts`, `interactions.test.ts`: ≥ 12 base reactions while standing); U02-02 required (T23) | E-INT-03, E-INT-04 | M-UI-02 | active |
| AC4.3 | verbatim lines in evening, night-chill and sleep; asleep stays asleep | U04-03, U04-17 exist | E-INT-01, E-INT-02 (in sleep every reaction is turn-over or sleep-mumble), E-SMK-02 | M-UI-02 | active |
| AC4.4 | touch, mouse, pen; no zoom, scroll or selection; light haptic tick | U02-01 required | E-INT-05, E-INT-06, E-INT-07, E-INT-08 | M-UI-02 | active |

### F5 Wardrobe
| AC | Checked | Unit (owner) | E2E | Device | Status |
|---|---|---|---|---|---|
| AC5.1 | ten outfits for a man aged 20–25 (in `stand`; special poses keep their outfit, ADR-018); from 02's outfit change (D6): casual jacket, hoodie, office, streetwear, sporty, beach, suit (no rose, no tie), date night, chef, pajamas | U02-03 required (T22), U02-08 exists (`sprites.test.ts`, `wardrobe.test.ts`) | E-WRD-06 (each renders, all look different; the ids come from `OUTFIT_IDS`, so the new set needed no test change), V-02 | M-UI-01 | active + visual (D6 landed in ef90080) |
| AC5.2 | sheet: ten thumbnails + Auto; a pick shows in `stand` until the scene ends; special poses keep their outfit and the sheet says so; survives a reload; a stored pick of an outfit that no longer exists is dropped (D6); in special poses the outfit cards are unavailable, also to assistive technology (QA-015) | U02-07 required (T24), U01-11 exists (`outfit-override.test.ts`) | E-WRD-01, E-WRD-02, E-WRD-03, E-WRD-04, E-WRD-05, E-WRD-07, E-WRD-08, E-WRD-09, E-SET-03 | M-UI-05 | active |

### F6 Live backgrounds
| AC | Checked | Unit (owner) | E2E | Device | Status |
|---|---|---|---|---|---|
| AC6.1 | six locations with lighting variants, raster art with code-driven ambient overlays | U03-01 required (T31/T32) | E-SCN-01 (`data-location`, `data-lighting`), E-MOT-05 (every place and light moves), V-01 | M-UI-01 | active |
| AC6.2 | cross-fade ≤ 800 ms | U03-01 required (T30) | E-SCN-10 | — | active |
| AC6.3 | portrait phones 320–480 px edge to edge, 9:16 column on wider screens, safe areas | — | E-LAY-01…E-LAY-09 | M-UI-01 (notch, gesture bar) | active |

### F7 Hidden sleep diary
| AC | Checked | Unit (owner) | E2E | Device | Status |
|---|---|---|---|---|---|
| AC7.1 | one entry per night: start of the first ≥ 20-min stretch covering 00:20 or starting before 08:00, never before 18:00 | U05-04 exists (`src/core/sleep/detect.test.ts`) | E-DIA-02 (8 scenarios end to end), E-DIA-03 (one per night) | M-DIA-02…M-DIA-08 | active |
| AC7.2 | notification wake-ups are not use | U05-04 exists | E-DIA-02 "notification wake-ups" | M-DIA-04 | active |
| AC7.3 | no background service, no persistent notification; backfill 7 nights; foreground fallback | U05-06 exists (`sleep-diary.test.ts`) | — | M-DIA-09, M-DIA-10, M-DIA-11 | unit + manual |
| AC7.4 | IndexedDB only, never sent anywhere | U05-01, U05-02 exist (`storage.test.ts`) | E-DIA-05, E-NET-01, E-STA-02 | M-PRV-01, M-DAT-01 (kept after a power loss) | active |
| AC7.5 | no entry on the main screen; Settings → Sleep diary; list and clear all | U05-08 exists (`diary.test.ts`) | E-DIA-01, E-DIA-04, E-SET-01, E-A11Y-09 | M-DIA-12 | active (QA-009 fixed in 3c09b9d) |
| AC7.6 | pure detection with the listed cases | U05-04 exists: every listed case plus the ARCH §7.4 examples and edges | (E-DIA-02 mirrors the main cases end to end) | — | exists |

### F8 Web preview and debug tools
| AC | Checked | Unit (owner) | E2E | Device | Status |
|---|---|---|---|---|---|
| AC8.1 | local review only; servers on 127.0.0.1 (D1) | — | E-STA-06 | — | active |
| AC8.2 | `?debug=1` panel: time travel, scene jumps, speeds, notifications, 90-day plan, event injection, reset; excluded from Android | U01-01 exists (`params.test.ts`), U04-18 exists (`debug.test.ts`, `presets.test.ts`) | E-DBG-01…E-DBG-09, E-NTF-04, E-NTF-08, E-DIA-06, E-BLD-01, E-BLD-02 | — | active |

### F9 Android app
| AC | Checked | Unit (owner) | E2E / static | Device | Status |
|---|---|---|---|---|---|
| AC9.1 | Capacitor project, name, package id, icon and splash | — | E-STA-04, E-SMK-03 (web favicon, home-screen and manifest icons), release check (package, label, launcher icons in the APK) | M-INS-01 | E-STA-04 and E-SMK-03 active; APK 1.0.1 checked (verdict 2026-12-05-d241891); splash manual |
| AC9.2 | APK ≤ 15 MB; cold start ≤ 2 s; fully offline | — | E-NET-03 (no internet needed), E-MOT-06 (web proxy: cold start of the preview ≤ 2.5 s at 4× CPU throttling, `QA_PERF=1`), release check (size) | M-APK-01, M-APK-02, M-PRV-02 | E-MOT-06 active (@perf; a painted scene in 0.62 s and 0.64 s, median, at b516b05); APK 1.0.1: 6.78 MiB; cold start on the phone manual |
| AC9.3 | CI debug APK on push to main; a signed release APK attached to a GitHub Release (tag `v*`) when the owner approves | — | QA procedure (workflow review), release check | M-REL-01 | CI blocked: Actions unavailable (billing, Q6). Release: the signed APK is built locally (`npm run android:release`, owner decision 2026-12-05) and passed the release check (1.0.1: verdict 2026-12-05-d241891; it replaces 1.0.0, verdict 2026-12-05-44f85a7, in which Android Back did nothing, QA-017). Delivered as a local file and, since 2026-12-06, published as GitHub Release `v1.0.1` (tag on d241891, created by the owner's account; the APK is the only asset; the supervisor verified that the public download is byte-identical to the validated APK, SHA-256 `62700dad…46ce`) |
| AC9.4 | only the listed permissions (plus VIBRATE, supervisor decision 2026-12-04); no INTERNET (ADR-006), no location or contacts | `src/platform/android/manifest.test.ts` pins the set (05, merged in 06dd382) | E-STA-03 (source manifest: requested permissions, explicit INTERNET removal), release check (the APK's merged manifest) | M-PRV-01 (merged manifest of the APK) | active; APK 1.0.1: exactly the list of ARCHITECTURE §10, which also names androidx.core's own signature-level permission (since 7d9f99d) |
| AC9.5 | Android Back (button and gesture) closes the topmost open sheet or dialog (the diary goes back to Settings; the first-run flow is skipped as with Escape); with nothing open the app leaves and keeps running | U05-11 exists (`back.test.ts`, `platform.test.ts`) | E-A11Y-02, E-A11Y-03 (Escape, which Back sends to the topmost dialog, closes a sheet and returns the focus); the web preview has no Android Back | M-UI-06 | unit + manual; 1.0.1 on the emulator: Back works with the key and the gesture (05, T65); QA-017 fixed in 1.0.1 |
| AC9.6 | a newer release installs over the previous one as an update (same package and signing key, higher versionCode) and keeps settings, the sleep diary and the scheduled reminders | U05-02 exists (every earlier database version upgrades with its data) | release check (package and certificate of the previous release, a higher versionCode: verdict 2026-12-05-d241891) | M-UPG-01 | static + manual; 1.0.0 → 1.0.1 on the emulator: the data and all 358 scheduled alarms kept (05, T65) |

### F10 Onboarding and settings (Should)
| AC | Checked | Unit (owner) | E2E | Device | Status |
|---|---|---|---|---|---|
| AC10.1 | intro, notification permission, exact-alarm check, battery tip | U05-09 exists (`onboarding.test.ts`) | E-A11Y-07, E-A11Y-08 (keyboard and focus, shown from the debug panel) | M-ONB-01 | active (QA-007 and QA-008 fixed in 7665b7e); device manual |
| AC10.2 | per-category switches, test notification, diary with usage-access status and system-setting button, reset outfit, about and version | U05-08 exists | E-SET-01…E-SET-05 | M-ONB-02, M-DIA-01, M-DAT-01 | active |

### F11 Action bar (Could)
| AC | Checked | Status |
|---|---|---|
| AC11.1 | three quick actions with scene-fitting animations | not scheduled; tests are written when a task exists |

### F12 UI language (Must, owner request 2026-12-04, ADR-020, D7)
| AC | Checked | Unit (owner) | E2E | Device | Status |
|---|---|---|---|---|---|
| AC12.1 | Settings has a "Language · Ngôn ngữ" control with "English" and "Tiếng Việt"; a switch updates the visible chrome at once, without a reload, and is saved on the device | U05-10 exists (`settings.test.ts`: names each language in itself, saves it and switches), U01-10 exists (`src/app/language.test.ts`: the app follows a saved change at once) | E-LNG-03 | M-LNG-01 | active (792089f) |
| AC12.2 | no saved choice: the device decides (Vietnamese when the device lists Vietnamese before English, otherwise English); a saved choice wins; `<html lang>` follows the active language | U01-09 exists (`src/i18n/i18n.test.ts`, `src/app/language.test.ts`) | E-LNG-01, E-LNG-02, E-LNG-04, E-LNG-09 | M-LNG-01 | active |
| AC12.3 | every chrome string translated, including `aria-label`, `title` and `alt`: toolbar, sheets, wardrobe and outfit names, Settings, first-run dialog, diary, toasts, scene descriptions; the Android notification channel's name and description | U01-08 exists (`src/i18n/catalogs.test.ts`), U01-10 exists (channel renamed at each change), U02-09, U03-04 and U05-10 exist | E-LNG-05 (per surface), E-LNG-06, E-LNG-07, V-03 | M-LNG-01 (texts and the channel in Android's app settings) | active: E-LNG-05 for every surface (wardrobe and character since a19929e), E-LNG-06/07 |
| AC12.4 | not translated: the character's lines and the notification titles and texts (marked `lang="vi"`), the app name "Sleep Reminder", the debug panel | U04-15 (content lock), U01-10 (toast `lang`) | E-LNG-08 | M-LNG-02 | active |
| AC12.5 | the build fails on a string missing or empty in either language or with other placeholders; the Vietnamese chrome avoids second-person pronouns and calls the character "anh ấy" | U01-08 exists (`catalogs.test.ts`: missing, empty and extra keys, placeholders, "bạn"; every `strings.ts` is checked) | — | — | exists; the wording is reviewed with each new catalogue (QA procedure §3.6) |

### Limits, content and privacy (PROJECT §6, ARCHITECTURE §10–§11, AGENTS.md)
| Item | Checked by | Status |
|---|---|---|
| No cost, no paid service | QA procedure §3.9 | per SHA |
| Code ≤ 150 KB gzip; each image ≤ 350 KB; all images ≤ 6 MB | `check:size` | active (code 99.81 KB; 60 images, 3.63 MB, largest 316 KB at 731ba3e) |
| APK ≤ 15 MB | M-APK-01 | manual |
| Original content; third-party fonts or art only with a permissive licence in ATTRIBUTIONS.md | E-STA-05 (OFL/CC0 packages must be listed), QA procedure §3.6 | active |
| Reference photo never committed | QA procedure §3.6 (every new image reviewed), `check:denylist` | per SHA |
| No network requests; CSP | E-NET-01, E-NET-02, E-NET-03, E-STA-02, guard of every test | active |
| No dynamic HTML, no eval | E-STA-01 | active |
| Code dependencies MIT-compatible (direct and shipped) | E-STA-05 | active |
| IndexedDB upgrades additive and tested (AGENTS §7) | U05-02 (exists, with a negative control), E-DIA-07 (older app read-only, yields to an upgrade), E-DIA-08, QA procedure §3.7 | active (QA-011 fixed in cdaeb06) |
| Commit identity and messages, denylist, lockfile | `check:denylist` in a linked worktree at the SHA, `check:lockfile` | per SHA |

## 4. Unit tests expected from each area

Unit tests belong to the owner of the code; QA checks in each validation that the required ones exist and run.

| Id | Area | Test | AC | Status |
|---|---|---|---|---|
| U01-01 | 01 | `parseDebugParams` (`params.test.ts`) | AC8.2 | exists |
| U01-02…05 | 01 | bubble, toast, shell and sheet; guards (`guards.test.mjs`, `check-denylist.test.mjs`) | — | exist |
| U01-06 | 01 | `claimSettingsChanges` claims only the keys it handles (`settings-events.test.ts`) | ARCH §5.1 | exists |
| U01-07 | 01 | tick scheduling of the composition root: switch within 5 s, re-check on clock jump, visibility, resume | AC1.2 | covered end to end (E-SCN-03…06, negative controls NC-01/NC-02); ARCH §13 unit-tests pure modules, not `main.ts` |
| U01-08 | 01 | chrome catalogues: every key in both languages, no empty value, no extra key, the same placeholders in both, no "bạn"; every catalogue is a `strings.ts` file, so the test reads them all | AC12.3, AC12.5 | exists (`src/i18n/catalogs.test.ts`) |
| U01-09 | 01 | language rule: the first app language in `navigator.languages` (else English); a saved `language` wins; an unknown saved value falls back to the device | AC12.2 | exists (`src/i18n/i18n.test.ts`, `src/app/language.test.ts`) |
| U01-10 | 01 | `<html lang>` and the Android notification channel's texts follow the UI language at start and at each change; the app follows a device change while nothing is saved; the toast keeps its title and text `lang="vi"` | AC12.1, AC12.2, AC12.3, AC12.4 | exists (`src/app/language.test.ts`, `src/ui/toast/toast.test.ts`) |
| U01-11 | 01 | a stored `outfitOverride` whose `outfit` is not in `OUTFIT_IDS` (or whose `until` cannot be read, QA-012) is dropped on start | AC5.2 | exists (`src/app/outfit-override.test.ts`, f320bd0) |
| U02-01 | 02 | gesture recognition: tap, double, triple, long press ≥ 600 ms, swipes, shake; zones | AC4.1 | required (T23) |
| U02-02 | 02 | reactions ≤ 2.5 s, interruptible; `play()` resolves on finish and on interrupt | AC4.2 | required (T23) |
| U02-03 | 02 | every outfit in `stand` and the own outfit of every special pose render; chef hat | AC3.2, AC5.1 | required (T21, T22) |
| U02-04 | 02 | reduced motion: smaller amplitudes, no large loops | AC3.4 | required |
| U02-05 | 02 | `setPaused(true)` stops every animation | AC3.3 | required |
| U02-06 | 02 | appearance defaults and sprite metadata (`sprites.json`) complete for every pose and outfit used | AC3.1 | required |
| U02-07 | 02 | wardrobe: Auto + ten outfits, current choice marked, note in special poses, pick and Auto callbacks | AC5.2 | required (T24) |
| U02-08 | 02 | `OUTFIT_IDS` is the ten outfits of D6; stand sprite, sprite metadata and thumbnail for each, including `suit` and `date-night`; no art or metadata left for removed outfits | AC5.1 | exists (`src/character/sprites.test.ts`, `src/ui/wardrobe/wardrobe.test.ts`) |
| U02-09 | 02 | the wardrobe (title, Auto, outfit names, the special-pose note) and the character's accessible name in the active language, switching at once | AC12.3 | exists (`src/character/character.test.ts`, `src/ui/wardrobe/wardrobe.test.ts`) |
| U03-01 | 03 | `show()` per location and lighting; cross-fade ≤ 800 ms; character slot per (location, pose) | AC6.1, AC6.2 | required (T30–T32) |
| U03-02 | 03 | live clock shows the clock's HH:MM and follows jumps | AC1.5 | required (T33) |
| U03-03 | 03 | ambient overlays pause and honour reduced motion | AC3.3, AC3.4 | required (T33) |
| U03-04 | 03 | each painting described (`alt`) in the active language; the paintings on screen renamed at a change | AC12.3 | exists (`src/scenes/scenes.test.ts` "UI language", 37659a0) |
| U04-01 | 04 | `resolveScene` boundary minutes; the look of PROJECT §3; every 10 minutes of a year (`schedule.test.ts`) | AC1.1 | exists |
| U04-02 | 04 | night-chill spans midnight | AC1.1, ADR-011 | exists |
| U04-03 | 04 | fixed lines only in evening, night-chill and sleep; `buildPlan` leaves out switched-off categories | AC4.3, AC2.8 | exists |
| U04-04 | 04 | lunch location per (seed, date), independent reference; afternoon rule; kitchen ⇒ chef + cook (`schedule.test.ts`) | AC1.3, AC1.4 | exists |
| U04-05 | 04 | lunch and afternoon places about equally often | A5 | exists |
| U04-06 | 04 | clock: device time, travel, speed, reset, jumps (`clock.test.ts`) | AC8.2 | exists |
| U04-07 | 04 | day keys, local times (`day.test.ts`); `rngFor` against an independent reference, `pick`, `shuffle` (`rng.test.ts`) | ARCH §6 | exists |
| U04-09 | 04 | notification ids `YYYYMMDD * 10 + slot` (`planner.test.ts`) | AGENTS §7 | exists |
| U04-11 | 04 | every plan rule for a year and several seeds; afternoon whole minutes in [13:00, 18:00) ≥ 60 min apart | AC2.1 | exists |
| U04-12 | 04 | each complete cycle of 50 uses every message once; the swap rule between cycles | AC2.3 | exists |
| U04-13 | 04 | both afternoon draws of a day in the same cycle (so they differ) | AC2.1, A3 | exists |
| U04-14 | 04 | plan deterministic per (seed, date); independent reference for a known seed; checker negative controls | AC2.3 | exists |
| U04-15 | 04 | 3 × 50 messages, sentence #1 verbatim, no duplicates after normalisation, ≤ 120 characters, SHA-256 lock (`content.test.ts`) | AC2.2 | exists |
| U04-16 | 04 | ≥ 3 lines per reaction, no unknown reaction | AC4.2 | exists |
| U04-17 | 04 | `decideInteraction`: zone × gesture table, ≥ 12 base reactions, fixed lines, asleep stays asleep, pose-aware (`interactions.test.ts`) | AC4.2, AC4.3 | exists |
| U04-18 | 04 | debug panel: jumps, lunch search, travel, speeds, next notification, plan, presets, seed and link, reset, saved state (`debug.test.ts`, `presets.test.ts`) | AC8.2 | exists |
| U05-01 | 05 | IndexedDB v1 stores, round trips, one entry per night under concurrent backfills (`storage.test.ts`) | AC7.4, ARCH §8 | exists |
| U05-02 | 05 | migration harness: every earlier version upgrades with its data; a destructive migration is caught; a newer database is opened read-only and never changed | AGENTS §7 | exists |
| U05-03 | 05 | web notifier: opening window, no replay, ×600 without skips, reload dedupe, far jumps (`web-notifier.test.ts`) | AC2.7 | exists |
| U05-04 | 05 | `detectSleepOnset`: every AC7.6 case, ARCH §7.4 examples, 18:00/08:00 edges, undecided nights (`detect.test.ts`) | AC7.1, AC7.2, AC7.6 | exists |
| U05-05 | 05 | `nightWindow` and night helpers | ARCH §7.4 | exists |
| U05-06 | 05 | `runSleepDiary`: entry with local time, 7-night backfill, fallback C, concurrent calls (`sleep-diary.test.ts`) | AC7.3 | exists |
| U05-07 | 05 | Android notifier `sync()`: exact allow-while-idle, idempotent, inexact fallback, permission flow (`android.test.ts`) | AC2.4, AC2.6 | exists |
| U05-08 | 05 | settings (switches, test notification, warnings, usage access, reset outfit) and diary viewer (`settings.test.ts`, `diary.test.ts`) | AC2.8, AC7.5, AC10.2 | exists |
| U05-09 | 05 | onboarding flow (`onboarding.test.ts`) | AC10.1 | exists |
| U05-10 | 05 | the Settings language control ("English", "Tiếng Việt", each named in itself) saves `language` and announces it (`sr:settings-changed`); Settings, diary and first-run dialog follow the UI language; the Android channel is named in it | AC12.1, AC12.3 | exists (`settings.test.ts`, `diary.test.ts`, `onboarding.test.ts`, `android.test.ts`) |
| U05-11 | 05 | Android Back: the topmost shown dialog's own back control (`[data-back]`), else Escape on that dialog, else the app moves to the background; one dialog per press; registered on the App plugin | AC9.5, QA-017 | exists (`src/platform/android/back.test.ts`, `platform.test.ts`) |

## 5. End-to-end catalogue

Default set-up: fixed seed, 390 × 844 touch, `Asia/Ho_Chi_Minh`. "Opens at T" means `?debug=1&at=2026-12-04TT&seed=…`.

### 5.1 Smoke (`smoke.spec.ts`)
| Id | Steps | Expected | Status |
|---|---|---|---|
| E-SMK-01 | Open without parameters | a valid `data-scene`, character visible, page offset UTC+07:00 | active |
| E-SMK-02 | Open at 19:00; tap the body | evening at night-food-street; bubble shows the evening line verbatim | active |
| E-SMK-03 | Read the icon links and the web manifest; fetch every icon | favicon, home-screen icon and manifest icons: 200, `image/png`, PNG signature, the declared pixel size | active |

### 5.2 Scenes (`scenes.spec.ts`)
| Id | Steps | Expected | Status |
|---|---|---|---|
| E-SCN-01 | Open at 02:00, 08:10, 09:30, 12:00, 15:00, 19:30, 22:30, 00:10 | hooks match PROJECT §3: scene, allowed location, lighting, pose, default outfit (kitchen ⇒ cook + chef) | active |
| E-SCN-02 | Open at each AC1.1 boundary minute | the scene of that minute | active |
| E-SCN-03 | Fake clock: load 4.5 s before 00:20, 08:00, 21:00; run to −1 s, then to +5 s | old scene at −1 s, new scene at +5 s, same document | active |
| E-SCN-04 | Open at 10:50 and 17:50 with `speed=60` | lunch, then evening, within 20 s real time, no reload; every scene check reads one snapshot of the hooks | active |
| E-SCN-05 | Fake clock 00:00:30; fast-forward a whole day in 1-minute steps | the scene changes exactly 7 times, in order, each within 60 s of its boundary | active |
| E-SCN-06 | Fake clock 07:59:30 (paused); hide the page; jump 2 min; show it | stays sleep while hidden; wake-up as soon as it is shown (no timer ran) | active |
| E-SCN-07 | Open at 12:00, 12:45, reload, then 15:00 | same lunch location each time; afternoon = lunch location, or office/cafe after a kitchen lunch | active |
| E-SCN-08 | Open at 12:00 and 15:00 on 21 dates; then another seed | all three locations appear; kitchen ⇒ chef + cook; afternoon rule; another seed gives another sequence | active |
| E-SCN-09 | Fake clock 19:07:30; run 60 s | stage clock (`scene-clock`, else the first `<time>`; `datetime` if set, else text) shows 19:07, then 19:08; a `datetime` is `YYYY-MM-DDTHH:MM` | active (QA-013 fixed in bc79997) |
| E-SCN-10 | Fake clock across 21:00 | a finite transition runs in the stage; every one ends within 800 ms | active |

### 5.3 Interactions (`interactions.spec.ts`)
| Id | Steps | Expected | Status |
|---|---|---|---|
| E-INT-01 | In evening (19:30), night-chill (22:30) and sleep (02:00), tap every visible zone | bubble shows that scene's line verbatim each time; sleep keeps `lie-sleep` and every reaction is turn-over or sleep-mumble | active |
| E-INT-02 | Same scenes: double, triple tap, long press, four swipes, shake | the scene line every time; asleep stays asleep (as E-INT-01) | active |
| E-INT-03 | Morning (09:30): tap every zone | a non-empty line of ≤ 90 characters that is not a scene line | active |
| E-INT-04 | Afternoon: every zone × 1/2/3 taps, long press, four swipes, shake; a page observer logs every `data-reaction` with its start and end | each gesture starts a reaction; ≥ 12 distinct ids; each lasts < 2.5 s; a swipe during the long-press reaction ends it as the next starts | active |
| E-INT-05 | Evening: touch tap, mouse click and pen tap on the body | the line each time | active |
| E-INT-06 | Evening: double and triple taps and 1 s long presses on body, face and background | no zoom, scroll or selection; same document; stage unmoved | active |
| E-INT-07 | Evening: tap | `navigator.vibrate` called, ≤ 50 ms | active |
| E-INT-08 | Evening: taps, long press and four swipes on body and face | `<html>` overscroll-behavior none/contain; no navigation, zoom or scroll | active (QA-001 fixed in caa1986) |

### 5.4 Wardrobe (`wardrobe.spec.ts`)
| Id | Steps | Expected | Status |
|---|---|---|---|
| E-WRD-01 | Open the wardrobe | 11 items: Auto + 10 outfits, each with a label and a thumbnail that loads | active |
| E-WRD-02 | Morning (stand): pick beach; reopen; pick Auto | `data-outfit` beach and marked current; then hoodie and Auto marked | active |
| E-WRD-03 | Fake clock 10:59:40: pick sporty; run to 10:59:55, then 11:00:05 | sporty until 11:00; then the lunch default; Auto marked | active |
| E-WRD-04 | Morning (stand): open the wardrobe; then night-chill, sleep, wake-up: open it, tap the beach card (unavailable since QA-015's fix, still there to tap), close, reload | stand pose: no `wardrobe-note`; special poses: `wardrobe-note` visible, the tap changes nothing, the outfit stays the scene default, also after the reload (ADR-018) | active |
| E-WRD-05 | Morning: pick streetwear; reload; open at 11:30 | still streetwear after the reload; lunch default after the scene end | active |
| E-WRD-06 | Morning: pick every outfit | `data-outfit` follows; images load; every pair of outfits looks different (≥ 0.5 % of pixels) | active |
| E-WRD-07 | store `outfitOverride` beach with `until` "not-a-date" in the morning; open 14:00 | the afternoon default outfit (a stand-pose scene, so ADR-018 cannot hide the pick) | active (QA-012 fixed in f320bd0) |
| E-WRD-08 | Morning: store `outfitOverride` beach with `until` 10:59 and reload (control); then the same with the removed id `ao-dai` (data of an older version) and reload | the control shows beach; then the scene default (hoodie), Auto marked, no page error, and the stored override cleared | active (guard f320bd0; NC-42, NC-43) |
| E-WRD-09 | Morning: open the wardrobe; night-chill: open it, tap the beach card, focus the sporty card and press Enter, then pick Auto | stand pose: no card `aria-disabled`; special pose: every outfit card `aria-disabled="true"` and described by the visible note (`aria-describedby`), Auto available; after the tap and Enter the sheet stays open, the focus stays on the card, Auto still marked, the scene look unchanged; Auto closes the sheet | active (QA-015 fixed in f7f941d; NC-47…NC-49) |

E-WRD-01, E-WRD-06 and V-02 take the outfits from the contract's `OUTFIT_IDS`, so 02's new set needed no test change;
only E-WRD-08 names a removed outfit, as stored data.

### 5.5 Notifications (`notifications.spec.ts`)
| Id | Steps | Expected | Status |
|---|---|---|---|
| E-NTF-01 | Fake clock 10:59:50; run 15 s | exactly one lunch notification within 5 s of 11:00; toast (role status) with title and full body | active |
| E-NTF-02 | Fake clock 00:00:30; fast-forward 24 h in 59 s steps | exactly morning 08:00, lunch 11:00, afternoon ×2 in [13:00, 18:00) ≥ 60 min apart; nothing else | active |
| E-NTF-03 | Fake clock 12:59:30 → 18:00:30 | two afternoon notifications with different texts | active |
| E-NTF-04 | Debug panel, Plan tab: send each category | `sr:notify` of that category; the toast shows its body | active |
| E-NTF-05 | Permission granted; fake clock across 08:00 | one `showNotification` with the same title and body as the toast | active |
| E-NTF-06 | Open; wait 1 s | no permission prompt without a user action | active |
| E-NTF-07 | Settings: switch lunch off; run across 11:00 | no notification | active |
| E-NTF-08 | Fake clock 07:59:30; Plan tab; run across 08:00 | 360 rows (90 days × 4, AC2.4; pinned in the test, not read from `PLAN_DAYS`), ids 202612041 … 202703034; the 08:00 body equals row 1 | active (NC-51) |

### 5.6 Debug panel (`debug.spec.ts`)
| Id | Steps | Expected | Status |
|---|---|---|---|
| E-DBG-01 | Open without and with `?debug=1` | no panel, then a visible panel | active |
| E-DBG-02 | Time tab: jump to each scene | each scene with its PROJECT §3 look; its chip pressed | active |
| E-DBG-03 | ×600 for 3 s, then ×1 for 2 s | the clock advances ≥ 15 min, then ≤ 1 min | active |
| E-DBG-04 | Fake device time 15:00; open at 19:30; press Now | evening, then afternoon | active |
| E-DBG-05 | Travel to 2026-12-24 22:15 (date-time field, Enter) | night-chill, clock 22:15 | active |
| E-DBG-06 | Pick beach; App tab: Reset local data, tap twice | still beach after one tap; Auto again (hoodie) after the reload | active |
| E-DBG-07 | Fake device time 09:00; jump to evening in the panel; reload | still evening (saved debug clock, ARCHITECTURE §4) | active |
| E-DBG-08 | App tab | shows the seed of the page | active |
| E-DBG-09 | store `debugClock` with a non-number `offsetMs`; open `?debug=1&at=…T19:30` | the app starts in the evening scene with the panel (the stored value is ignored) | active (QA-012 fixed in ee4931e) |

### 5.7 Sleep diary (`diary.spec.ts`)
Detection scenarios: synthetic events (local times, a screen-on before every unlock) are added for night 2026-12-03 and
the app is reloaded at 2026-12-04 09:00, so `runSleepDiary` runs on start.

| Id | Events (unlocked sessions) | Expected | Status |
|---|---|---|---|
| E-DIA-01 | Open; look for a diary entry point; Settings → Sleep diary | none on the main screen; diary dialog with no rows | active |
| E-DIA-02 asleep before 00:20 | 22:00–23:10; morning 07:30 | one entry: 23:10 khò khò, night 2026-12-03 | active |
| E-DIA-02 short break | 21:00–21:30, 22:10–00:40; 07:30 | 00:40 | active |
| E-DIA-02 phone down 00:10 | 23:00–00:10, 00:25–00:50; 07:30 | 00:50 | active |
| E-DIA-02 notification wake-ups | 23:00–23:30; screen on/off without unlock at 01:00 and 03:00; 07:30 | 23:30 | active |
| E-DIA-02 power off | 23:00 → shutdown 23:45; startup 07:00; 07:30 | 23:45 | active |
| E-DIA-02 stretch < 20 min | 23:00–00:30, 00:45–01:05; 07:30 | 01:05 | active |
| E-DIA-02 untouched since the afternoon | 15:00–16:00; 08:30–08:40 | none | active |
| E-DIA-02 used all night | hh:00–hh:45 every hour 21:00–08:45 | none | active |
| E-DIA-03 | the first scenario, then more events for the same night, reload again | still one entry, 23:10 | active |
| E-DIA-04 | two stored entries (`sleep_log`); open the diary; Clear all twice | newest first with date, time and "khò khò"; the first tap only asks; the second empties the list | active |
| E-DIA-05 | a stored entry; reload | the entry is still listed; database `sleep-reminder` version 1 | active |
| E-DIA-07 | a stored entry; a same-origin page opens the database at version 2; reload the app; Clear all twice; reload | the open app gives way (upgrade succeeds without `blocked`); the older app runs read-only: the entry is listed, Clear all deletes nothing, the database stays at version 2 with the entry | active |
| E-DIA-08 | as E-DIA-07 up to the read-only reload; the same-origin page opens version 3 | the upgrade succeeds while the read-only app is open | active (QA-011 fixed in cdaeb06) |
| E-DIA-06 (×8) | Diary tab: apply each sleep preset (asleep 23:10, shower then 00:40, asleep 23:30 with wake-ups, wake-ups only, untouched since 16:00, used all night, powered off 00:50, no lock screen 23:45) | the diary viewer shows 23:10, 00:40, 23:30, none, none, none, 00:50, 23:45 (expected values from ARCHITECTURE §7.4, not from the preset labels) | active |

### 5.8 Layout (`layout.spec.ts`, includes the former `stage-geometry.spec.ts`)
| Id | Steps | Expected | Status |
|---|---|---|---|
| E-LAY-01 | 360×800, 390×844, 412×915 | stage box = the whole viewport (D2) | active |
| E-LAY-02 | Same sizes, every scene | no document scroll; toolbar, the clock (the `scene-clock` box, which is the painted face; a 1 × 1 px hidden mirror counts through a clock-sized container), debug panel and every hit zone inside the screen; character centred | active |
| E-LAY-03 | Same sizes: the longest line (night-chill) and the longest owner sentence as a toast | bubble and toast inside the screen; toast text not clipped | active |
| E-LAY-04 | 320×640, 480×854 | no overflow; the stage fills the screen | active |
| E-LAY-05 | 1280×800, 768×1024 (no touch) | centred full-height 9:16 column; no overflow | active |
| E-LAY-06 | Safe-area insets top 48, bottom 34 (DevTools emulation) | toolbar, clock, bubble, toast, wardrobe close button and last item inside the safe area | active |
| E-LAY-07 | 360×800: open wardrobe and settings | sheet inside the screen; last button reachable by scrolling inside the sheet | active |
| E-LAY-08 | 360×800: tap in night-chill, open the wardrobe; pin the bubble inside the sheet's opaque panel and keep it shown; once the panel stops changing (thumbnails load on the first open), screenshot it with the bubble hidden, shown, and lifted on top (control) | shown = hidden (< 0.05 % of pixels): the bubble paints below the sheet; the control differs (> 1 %) | active (QA-005 fixed in 282f56d; deterministic since 40633c8: the old with/without pair raced the thumbnails) |
| E-LAY-09 | 360×800, morning: add a full-stage layer with the highest z-index inside the stage, then next to it (control); screenshot the middle of both toolbar buttons each time | inside the stage: buttons unchanged (< 0.05 %), the stage is its own stacking context (today's scene layers use z-index 0–3, so only an added layer shows it); next to the stage: covered (> 50 %) | active (since b2dcac5) |

### 5.9 Accessibility (`a11y.spec.ts`)
| Id | Steps | Expected | Status |
|---|---|---|---|
| E-A11Y-01 | Inspect the page and each sheet | `lang` set; main "Sleep Reminder"; nav "Actions" with Wardrobe and Settings; character `role=img` with a name; bubble `role=status`; sheets `role=dialog`, `aria-modal`, named, with a labelled close button | active |
| E-A11Y-02 | Tab to each toolbar button; Enter; Escape | visible focus outline ≥ 2 px; focus moves into the dialog; Escape closes | active |
| E-A11Y-03 | Open a sheet with the keyboard; Escape | focus returns to the opening button | active (QA-002 fixed in 3537a6e) |
| E-A11Y-04 | Open a sheet; Tab 16 times | focus stays inside the dialog | active (QA-003 fixed in d00123e) |
| E-A11Y-05 | Measure every button in the toolbar and sheets | ≥ 24 × 24 px (WCAG 2.5.8); below 44 px is reported as an annotation | active |
| E-A11Y-06 | Tap in the evening; show a toast | bubble and toast text inside an element with `lang="vi"` | active (QA-004 fixed in fe20fe1) |
| E-A11Y-07 | Debug panel › App › Show onboarding; Enter; "Not now" with the keyboard | the focus is inside the dialog when it opens, on step 2 and on step 3 (where "Not now" is gone) | active (QA-007 fixed in 7665b7e) |
| E-A11Y-08 | Show onboarding; focus its button; Tab ×4, Shift+Tab ×3 | the focus never reaches a control behind the dialog (inside it, or out of the page with an `inert` background) | active (QA-008 fixed in 7665b7e) |
| E-A11Y-09 | Diary preset "asleep 23:10"; Settings › Open sleep diary | "khò khò" inside an element with `lang="vi"` | active (QA-009 fixed in 3c09b9d) |

### 5.10 Motion (`motion.spec.ts`)
| Id | Steps | Expected | Status |
|---|---|---|---|
| E-MOT-01 | Reduced motion; sleep, morning, lunch, evening, night-chill; wait until the stage is painted (as E-MOT-03); 5 screenshots 0.4 s apart | < 2 % of the stage pixels change per frame (provisional until the final art) | active |
| E-MOT-02 | Morning: tap the feet with full and with reduced motion | full motion moves > 4 px; reduced ≤ ½ of full | active |
| E-MOT-03 | Evening: wait until the stage is painted (painting decoded and fully opaque, sprite shown, no fade running); hide the page; 4 screenshots | < 0.05 % of pixels change; no running animation | active |
| E-MOT-04 | 4× CPU throttling; 3 s of frames per scene (`QA_PERF=1`, one worker); Playwright's trace screencast on, as configured (stricter than a phone; kept for the gates) | ≥ 55 fps | active (@perf); every scene 59.7–60.0 fps (median of 5) at d8f7cd4 (QA-016 fixed) |
| E-MOT-06 | Morning and evening: 5 cold starts each (new context, empty cache and IndexedDB, fixed time), 4× CPU throttling, 390 × 844 (`QA_PERF=1`, one worker); wall clock from the navigation request | median time to a painted stage (all hooks, painting decoded, a sprite shown) ≤ 2.5 s; the time until the fade-in ends is reported | active (@perf) |
| E-MOT-05 (×6) | Full motion; the bubble and the character's whole slot hidden with `opacity: 0 !important` (the largest box around him without a painting: the sprite, his idle overlays such as the z's and the steam, his shadow); every place and light of AC6.1 (bedroom dark, morning light and night lamp; street; night-food street; the office, cafe and kitchen lunches); 5 screenshots 0.8 s apart | more than 0.2 % of the stage differs from the first frame by more than 6 RGB levels (a faint glow or steam counts; the ticking wall clock alone stays near 0.05 %, NC-33) | active (since a19929e the character counts for nothing: `visibility: hidden` on the SVG left its sprite layers visible, and that version passed NC-33 in 6 of 6 places) |

### 5.11 Local only, static and build (`network`, `static`, `build`)
| Id | Steps | Expected | Status |
|---|---|---|---|
| E-NET-01 | Tour: every scene with taps on every zone; a wardrobe pick in the morning (outfit picks show only in the stand pose); settings, diary | only the local host contacted; guard clean | active |
| E-NET-02 | Read the CSP meta | exactly the policy of ARCHITECTURE §10 | active |
| E-NET-03 | Cut every host but 127.0.0.1; tap every zone, pick an outfit, open settings | everything works without the internet | active |
| E-STA-01 | Scan shipped code (src without tests, public, index.html) | no `innerHTML`/`outerHTML` assignment, `insertAdjacentHTML`, `document.write`, `eval`, `new Function`, string timers | active |
| E-STA-02 | Same files | no `fetch`, XHR, WebSocket, EventSource, `sendBeacon`, `importScripts`, external URLs (W3C namespaces allowed) | active |
| E-STA-03 | Android source manifest (XML comments ignored) | requested permissions (entries without `tools:node="remove"`) ⊆ AC9.4 plus VIBRATE; INTERNET not requested and removed explicitly with `tools:node="remove"`; `allowBackup="false"`; no cleartext; at most the launcher exported (removed components ignored) | active |
| E-STA-04 | `capacitor.config.ts` | appId, appName, webDir of ARCHITECTURE §9 | active |
| E-STA-05 | package.json, package-lock.json, ATTRIBUTIONS.md | code dependencies MIT, ISC, BSD, 0BSD or Apache-2.0; OFL/CC0 only for font or art packages listed in ATTRIBUTIONS.md | active |
| E-STA-06 | vite.config.ts | dev and preview servers on 127.0.0.1 only (D1, AGENTS §9) | active |
| E-BLD-01 | `VITE_TARGET=android` build into a temporary folder | no debug chunk, no debug-panel code | active |
| E-BLD-02 | Serve that build; open `?debug=1&at=19:30&speed=600` at device time 10:58:30; wait 3 s | morning (device time, speed 1); no debug panel | active |

### 5.12 Settings (`settings.spec.ts`, includes the former `settings-changed.spec.ts`)
| Id | Steps | Expected | Status |
|---|---|---|---|
| E-SET-01 | Open Settings; Open sleep diary | the diary opens and Settings closes | active |
| E-SET-02 | Open Settings; send a test notification | a switch per category (`role=switch`, named, on); notification and usage-access status; reset outfit; version `vX.Y.Z`; a toast | active |
| E-SET-03 | Pick beach; Settings → Reset outfit | Auto again (hoodie) | active |
| E-SET-04 | Switch lunch off; reload | lunch still off, morning on | active |
| E-SET-05 | Dispatch `sr:settings-changed` for each key with timers paused | main.ts claims and applies `outfitOverride` and `notificationPrefs` only | active |

### 5.13 Visual capture (`visual.spec.ts`, not a gate)
V-01 every scene at the three phone sizes, V-02 every outfit in the stand pose, V-03 bubble with toast, sheets and debug
panel on an English and on a Vietnamese device. Screenshots go to `QA_SHOTS_DIR` (outside the repository) for the
owner's and the supervisor's review; with D6, the V-02 review also confirms that the suit has neither a rose nor a tie.

### 5.14 UI language (`language.spec.ts`, F12, ADR-020)
The tests never copy the string catalogues (AC12.5 is the unit test U01-08). They open the same surface on an `en-US`
and on a `vi-VN` device (a context of its own; the suite otherwise runs as `en-US`) and compare: a Vietnamese chrome
text (text nodes, `aria-label`, `title`, `alt`, hidden ones included because they can show) must not use an English
word of three or more letters from the English screen. Skipped: the debug panel and, in an English UI, content marked
`lang="vi"` (the character's lines and the notification texts, AC12.4); a Vietnamese UI marks its own sheets
`lang="vi"`, so nothing is skipped there. Words the same in both languages are allowed only from a fixed list in the
spec: "Sleep Reminder" (AC12.4), "English", "Tiếng Việt", "Language", "Ngôn ngữ" (the control, AC12.1) and the
loanwords "Hoodie", "chibi", "Android", "app", "web", "debug" and "internet"; extending it needs the supervisor's
approval (NC-46 shows that one Settings string left in English still fails). A surface whose area has not translated
it yet is `notLanded` with that area; QA enables it after a `QA_STRICT=1` run.

| Id | Steps | Expected | Status |
|---|---|---|---|
| E-LNG-01 | `en-US` device, empty storage; open the toolbar, wardrobe and Settings | `<html lang="en">`; no Vietnamese chrome | active |
| E-LNG-02 | `vi-VN` device, empty storage | starts in Vietnamese: `<html lang="vi">` | active (8ae5c84) |
| E-LNG-03 | `en-US` device: Settings → "Tiếng Việt"; reload; Settings → "English" | the chrome changes at once in the same document; `<html lang="vi">`; the settings store holds `language` = `vi`; Vietnamese after the reload; English and `lang="en"` again after switching back, `language` = `en` | active (792089f) |
| E-LNG-04 | a stored `language` against the device: `en` on a `vi-VN` device, `vi` on an `en-US` device; reload | the stored choice wins both times | active (8ae5c84) |
| E-LNG-05 shell | Both devices: the toolbar landmark; open wardrobe and Settings and read the close buttons' own words | no English left in the landmark name and in "close" | active |
| E-LNG-05 per surface | Both devices: toolbar, wardrobe (night-chill, so the special-pose note shows), Settings, sleep diary (one stored night), first-run dialog (debug panel), scene paintings, character, in-app notification | no chrome left in English on the Vietnamese device | active: toolbar, scene and in-app notification since 8ae5c84 and 37659a0; Settings, diary and first-run dialog since 792089f; wardrobe and character since a19929e |
| E-LNG-06 | `vi-VN` at 360 × 800 and 320 × 640: wardrobe and Settings | no horizontal overflow; no text sticking out of its element (clipped or ellipsised) | active (Settings in Vietnamese since 792089f; the wardrobe is re-checked when 02 translates) |
| E-LNG-07 | `vi-VN`: main, toolbar, toolbar buttons, character, both sheets and their buttons | every landmark, dialog and control has an accessible name; sheets are `role=dialog` | active |
| E-LNG-08 | Both devices: tap in the evening; a morning toast from the debug panel; read the debug panel | the evening line verbatim with `lang="vi"`; the toast's `lang="vi"` texts, the debug panel's labels and the app name (title and `main` label "Sleep Reminder") the same on both | active |
| E-LNG-09 | `en-US` device with `language` = `vi` stored: debug panel → Reset local data (twice) | back to English (the choice is local data) | active (8ae5c84) |

## 6. Android device checklist

Run on the owner's phone (or an Android 13+ emulator) with each APK candidate before G3 and G4. `adb` commands are for a
USB-connected phone with developer options; `<pkg>` = `io.github.quocthai254.sleepreminder`. Record the phone model,
Android version and APK SHA in the verdict file. M-APK-02, M-APK-03 and M-DAT-01 need a real phone (an emulator runs on
the computer's CPU and storage); for them also record the Android System WebView version (Settings › Apps).

| Id | Set-up | Steps | Expected | AC |
|---|---|---|---|---|
| M-INS-01 | Fresh phone state | Sideload the APK; open it | Installs; name "Sleep Reminder"; chibi icon and splash; scene of the current time | AC9.1, J1 |
| M-ONB-01 | Fresh install, Android 13+ | First launch | Short intro; notification permission prompt; exact-alarm check; battery-optimisation tip; nothing more | AC10.1, AC2.6 |
| M-ONB-02 | After onboarding | Open Settings | Per-category switches, test notification, sleep diary (usage-access status and button), reset outfit, about and version | AC10.2 |
| M-NTF-01 | Permission granted; set the phone clock to 07:58 | Lock the phone (screen off) and wait for 08:00; repeat at 10:58 and before the afternoon times | Notification in the bar at 08:00, 11:00 and both afternoon times with app icon, title and full text (expanded: big text); tapping opens the app; nothing between 18:00 and 08:00 | AC2.1, AC2.4, AC2.5, J2 |
| M-NTF-02 | Plan synced | Reboot; do not open the app; wait for the next planned time (or check `adb shell dumpsys alarm` for `<pkg>`) | Alarms restored after the reboot; the notification arrives | AC2.4 |
| M-NTF-03 | Exact alarms unavailable: Android 12/12L only (API 31–32: Settings › Apps › Special app access › Alarms & reminders › off, or `adb shell cmd appops set <pkg> SCHEDULE_EXACT_ALARM deny`). From Android 13 the app holds `USE_EXACT_ALARM`, granted at install and not revocable, so use an API 31/32 emulator | Open the app and Settings; wait for the next time | Visible warning in Settings; notifications still arrive (possibly a few minutes late); no crash | AC2.6, R7 |
| M-LNG-01 | Phone language Vietnamese (Settings › System › Languages), fresh install | Open the app; Settings → English; close it from the recent apps and open it again; look at the app's notification settings in Android after each language | Starts in Vietnamese; the switch changes the UI at once; English after the restart; the notification channel's name and description follow the UI language | AC12.1, AC12.2, AC12.3 |
| M-LNG-02 | Each UI language | Wait for a planned notification; open the diary | Notification title and text unchanged (Vietnamese content); "khò khò" unchanged | AC12.4 |
| M-NTF-04 | Deny the notification permission | Use the app | No crash; Settings shows the permission state and how to fix it | AC2.6 |
| M-NTF-05 | Plan synced | Open and close the app 5 times; `adb shell dumpsys alarm` | Each planned id once (no duplicates); 4 per day for 90 days; re-sync idempotent | AC2.3, AC2.4 |
| M-NTF-06 | — | Switch lunch off in Settings | Lunch alarms removed; no 11:00 notification; switching on restores them | AC2.8 |
| M-NTF-07 | — | Settings › Send a test notification | A notification in the bar at once | AC10.2 |
| M-NTF-08 | App open at 07:59 | Change the phone time zone or time; resume the app at a scene boundary | Scene re-checked on resume and on the change; plan re-synced | AC1.2, AC2.4 |
| M-DIA-01 | Usage access off | Settings › Sleep diary | Status "Off"; the button opens the system Usage access screen; no crash | AC10.2, AC7.3 |
| M-DIA-02 | Usage access on | Use the phone until about 00:40, lock it, sleep; open the app in the morning | One entry for the night at about the lock time, "khò khò" | AC7.1 |
| M-DIA-03 | Usage access on | Lock the phone at about 23:10 and sleep | Entry at about 23:10 (D4) | AC7.1 |
| M-DIA-04 | Usage access on; a messenger sends a message at night | Do not unlock when the screen lights up | The wake-up does not move the entry | AC7.2 |
| M-DIA-05 | Usage access on | A break of ≥ 20 min before 00:20, use past 00:20, then sleep | Entry at the final lock time, not the break | AC7.1 |
| M-DIA-06 | Usage access on | Power the phone off for the night | Entry at the power-off time | AC7.1 |
| M-DIA-07 | Usage access on | Leave the phone untouched from the afternoon to the morning | No entry | AC7.1 |
| M-DIA-08 | Usage access on | Use the phone all night with breaks < 20 min until 08:00 | No entry | AC7.1 |
| M-DIA-09 | Usage access on | Do not open the app for 3 days; then open it | Entries for the 3 nights (backfill ≤ 7 nights) | AC7.3 |
| M-DIA-10 | Usage access off; app open at about 00:30 | Turn the screen off while the app is open; reopen ≥ 20 min later and after 00:20 | Entry at the screen-off time (foreground fallback) | AC7.3 |
| M-DIA-11 | Any | `adb shell dumpsys activity services <pkg>`; look at the notification shade overnight | No running service; no persistent notification | AC7.3 |
| M-DIA-12 | Entries exist | Main screen; Settings › Sleep diary › Clear all (twice) | No diary on the main screen; list with date, time and "khò khò"; clearing empties it | AC7.5 |
| M-DIA-13 | Phone without a lock screen (Screen lock: None) | Use and sleep as in M-DIA-02 | Entry close to the last use (no-lock heuristic, sessions ≥ 30 s) | R3 |
| M-PRV-01 | APK | `aapt2 dump permissions <apk>` (or `adb shell dumpsys package <pkg>`); check the merged manifest | Only POST_NOTIFICATIONS, USE_EXACT_ALARM / SCHEDULE_EXACT_ALARM, RECEIVE_BOOT_COMPLETED, WAKE_LOCK, PACKAGE_USAGE_STATS, VIBRATE; no INTERNET, location or contacts; `allowBackup=false` | AC9.4, ADR-006 |
| M-PRV-02 | Airplane mode | Use every screen for a day | Everything works offline | AC9.2 |
| M-APK-01 | APK | File size | ≤ 15 MB | AC9.2, §6 |
| M-APK-02 | Real phone; the app stopped (`adb shell am force-stop <pkg>`); Developer options › Show taps on | Five cold starts: `adb shell screenrecord --time-limit 5 /sdcard/sr-start.mp4`, tap the app icon on the home screen, `adb pull /sdcard/sr-start.mp4`, step through the frames; force-stop between the starts. Once: `adb shell am start -W -n <pkg>/.MainActivity` after a force-stop | Median from the tap (its touch dot) to the first frame with the painting and the character ≤ 2 s on a mid-range phone; record the five times and the `am start -W` TotalTime (the native part only: it ends at the first native frame, before the web content paints) | AC9.2 |
| M-APK-03 | Real phone; debug APK (only a debug build lets chrome://inspect open its WebView) | For each E-MOT-04 scene (sleep 02:00, morning 09:30, lunch 11:30, evening 19:30, night-chill 22:30; set the phone time): open the app, wait 2 s, run the frame-rate snippet below twice in chrome://inspect › the app's WebView › Console; then `adb shell dumpsys gfxinfo <pkg> reset`, wait 10 s, `adb shell dumpsys gfxinfo <pkg>` | Both runs ≥ 55 fps in every scene (note the screen's refresh rate); record the janky-frame share and the 90th-percentile frame time of gfxinfo (the release APK offers gfxinfo only) | AC3.3 |
| M-UPG-01 | Previous APK with data (outfit pick, diary entry, a switch off) and its reminders scheduled; `adb shell dumpsys alarm` lists them | Install the new APK over it (`adb install -r`, or open the new APK on the phone); before opening the app, `adb shell dumpsys alarm` again; then open it | Installs as an update; the same alarms are still scheduled before the app opens; data intact; the next reminder arrives; no crash | AC9.6, AGENTS §7 |
| M-UPG-02 | New APK with data | Install the previous APK over it (`adb install -r -d`) | The old app runs read-only with defaults and deletes nothing; reinstalling the new APK shows the data | AGENTS §7, ARCH §8 |
| M-DAT-01 | Real phone; usage access on; a night slept with the phone (as M-DIA-02) and the app not opened since | 1. Open the app (the diary records the night); switch Lunch off and within a few seconds force a power-off with the app on screen (hold the power button, on many phones with volume down, until the phone goes off; or pull the battery where possible). 2. Start the phone and open the app (start 1): note the diary and the switches; switch Afternoon off. 3. Close the app from the recent apps and open it (start 2); restart the phone and open it (start 3) | Start 1: the night is listed (recorded again from the usage events if the power loss took it and Android kept the events) and Lunch is off (a change from the last seconds before a power loss may be lost). Starts 2 and 3: the night and both switches exactly as left at start 1. A change of start 1 that is gone later is the known limit R-QA-6: record what was lost, whether new changes keep disappearing at each start, the phone model and the Android and WebView versions | AC7.4, AC10.2, AGENTS §7, ARCH §8 |
| M-UI-01 | — | Walk through every scene (change the phone time) | Edge to edge, no bars; nothing under the notch or the gesture bar; clock and lighting match; pose and outfit per PROJECT §3 | AC1.x, AC3.2, AC6.1, AC6.3 |
| M-UI-02 | — | Every zone × tap, double, triple, long press, swipes; shake the phone | Reactions with lines; scene lines in evening, night-chill and sleep; a light haptic tick; no zoom or scroll | AC4.1–AC4.4 |
| M-UI-03 | Developer options › Remove animations | Use the app | Calm motion, no large loops | AC3.4 |
| M-UI-04 | — | Press Home with the app open; check CPU with `adb shell top` | No CPU use in the background | AC3.3 |
| M-UI-05 | — | Pick an outfit in a stand scene; kill and reopen the app before the scene ends; wait for the boundary; open the wardrobe in a special pose | Outfit kept until the scene ends, then Auto; in a special pose the sheet says the pose keeps its outfit | AC5.2, ADR-018 |
| M-UI-06 | — | Press Back (the button, and the back gesture where the phone uses gestures) with: the wardrobe open; Settings open; the sleep diary open from Settings, then again; the first-run dialog (fresh install), also over an open sheet; nothing open. Then open the app from the recent apps | Each press acts on the topmost dialog only: the wardrobe and Settings close and the focus returns to their button; the diary goes back to Settings, the next press closes Settings; the first-run dialog is skipped. With nothing open the app goes to the background without a crash; reopened, it shows the current scene and keeps its reminders | AC9.5, QA-017 |
| M-REL-01 | Release candidate | Install the signed release APK on a clean phone | Installs and passes M-INS-01, M-NTF-01, M-PRV-01, M-UI-06 | AC9.3, G4 |

Frame-rate snippet for M-APK-03 (the measurement of E-MOT-04: animation frames per second over 3 s), for the console of
the app's WebView in chrome://inspect:

```js
await new Promise((done) => { let n = 0, t0 = 0; const step = (t) => { if (n++ === 0) t0 = t; if (t - t0 < 3000) requestAnimationFrame(step); else done(((n - 1) * 1000) / (t - t0)); }; requestAnimationFrame(step); });
```

## 7. Known defects and open questions

| Id | Area | Summary | Test | Status |
|---|---|---|---|---|
| QA-001 | 01 (base.css), 02 (character) | A horizontal swipe on the character can trigger the browser's swipe-to-go-back and leave the app (3 of 6 serial runs). `overscroll-behavior: none` is set on `<body>`, but the root scroller uses the value of `<html>`; `touch-action: none` on the character also prevents it (0 of 6 each). The character needs `touch-action: none` anyway for pointer-based swipe recognition (T23). | E-INT-08 | fixed in caa1986 (`<html>` overscroll); 6 of 6 serial runs pass |
| QA-002 | 01 (`createSheet`) | Closing a sheet loses the keyboard focus (WCAG 2.4.3). | E-A11Y-03 | fixed in 3537a6e |
| QA-003 | 01 (`createSheet`) | Tab leaves the modal sheet for the toolbar behind it (no focus containment). | E-A11Y-04 | fixed in d00123e |
| QA-004 | 01 (bubble, toast) | Vietnamese text inherits `lang="en"`; screen readers read it with an English voice (WCAG 3.1.2). | E-A11Y-06 | fixed in fe20fe1 |
| QA-005 | 01 (bubble.css, shell.css) | The speech bubble paints over an open sheet and covers its title, close button and rows: `.sr-bubble` has `z-index: 1` (added in ca81977), `.sr-sheet` none. With `.sr-sheet { z-index: 2 }` the check passes (positive control). | E-LAY-08 | fixed in 282f56d |
| QA-006 | 05 (`android/notifier.ts`) | Major. `sync` cancelled every pending alarm missing from its new plan, and the plan leaves out items due within 10 s or already past, so a sync at that moment (app start or resume, a switch change, the periodic re-sync) cancelled a reminder that was about to fire or was being delivered a little late. | U05-07 test "never cancels an alarm that is about to fire or just past due" | fixed in 04fd586 (found by 05), before the Android project merged |
| QA-007 | 05 (onboarding) | The first-run dialog never takes the focus: each step calls `primary.focus()` while `run()` still keeps the button disabled (re-enabled in `finally`), and "Not now" disappears under the focus on step 3. Keyboard and screen-reader users start outside the dialog (WCAG 2.4.3). | E-A11Y-07 | fixed in 7665b7e |
| QA-008 | 05 (onboarding) | Tab moves from the modal first-run dialog to the toolbar and the debug panel behind it (no containment, background not `inert`). | E-A11Y-08 | fixed in 7665b7e |
| QA-009 | 05 (diary) | The diary value "khò khò" (`SLEEP_VALUE`) inherits `lang="en"` (WCAG 3.1.2; QA-004 covered the bubble and the toast only). | E-A11Y-09 | fixed in 3c09b9d |
| QA-010 | 05 (settings) | A reminder switch missing from the stored prefs (data of an older version) showed as off while the planner kept planning it; changing another switch then stored it as off. | `settings.test.ts` "shows a switch missing from older saved prefs as on" | fixed in 477388e (05) |
| QA-011 | 05 (`storage.ts`) | The read-only fallback opens the newer database without a `versionchange` handler: while an older tab runs read-only, every later upgrade is blocked and the newer version cannot start (web preview; Android runs one version at a time). | E-DIA-08 | fixed in cdaeb06 |
| QA-012 | 01 (`main.ts`) | Stored values are used without checks: a non-number `debugClock.offsetMs` makes `clock.travel` throw, so `?debug=1` shows a blank page until site data is cleared; an `outfitOverride.until` that `Date.parse` cannot read never expires. | E-DBG-09, E-WRD-07 | fixed in f320bd0 (outfit override; a stored outfit that no longer exists is dropped too) and ee4931e (debug clock) |
| QA-013 | 03 (`scenes/view.ts`) | The `scene-clock` `<time>` shipped with `datetime="HH:MM"` instead of the approved `YYYY-MM-DDTHH:MM` (TEST_PLAN §8); the approved format passes E-SCN-09 (PC-10). | E-SCN-09 | fixed in bc79997 |
| QA-014 | 05 (`.github/workflows/android.yml`) | The release job puts the four signing secrets in job-level `env`: every step receives them, including `npm ci` (dependency install scripts), the web build, `npx cap sync` and the third-party `gradle/actions/setup-gradle`. | review of b2dcac5 (no test: Actions cannot run) | fixed in 6ec301e (secrets only in the check and signing steps; reviewed) |
| QA-015 | 02 (wardrobe) | In a special pose the outfit cards are dimmed (label 3.16:1 against 11.64:1; WCAG 1.4.3) but remain active toggle buttons for assistive technology (no `aria-disabled`); activating one closes the sheet without a change. | E-WRD-09 (since a19929e; the probe at b2dcac5 found it) | fixed in f7f941d: the cards are `aria-disabled` and described by the note; a tap keeps the sheet open and points at the note |
| QA-016 | 02 (`character.css`, the rig) | Major (AC3.3). Since dfc5e8e (breathing, z's and steam on the compositor) the sleep scene misses 55 fps at 4× CPU throttling on an idle machine: nine runs at b516b05 44.6–56.7 fps, median 51.8; b956a8e 58.3–60. Switching off the rig's breathing in `lie-sleep` gives 60 again (so does switching off the dark bedroom's ambient layer); the other scenes stay at 60. | E-MOT-04 sleep (`node tests/e2e/perf-run.ts`; verdict 2026-12-04-b516b05) | fixed in d8f7cd4: the breathing moves to a body box and the overlays stay outside it; sleep 59.3–60.0 fps in 11 of 11 runs (verdict 2026-12-04-d8f7cd4). Without tracing b516b05 also reached 60: the cost showed while the trace screencast captured every frame |
| QA-017 | 05 (`src/platform/android`) | Major. In 1.0.0 Android Back did nothing: without a `backButton` listener the App plugin swallows Back, so an open sheet did not close with Back and Back on the main screen did not leave the app. 05's emulator smoke test of the 1.0.0 APK found it. The web suite (no Android Back in the preview), the static release check and the device checklist (no Back item until M-UI-06) could not. | `back.test.ts`, `platform.test.ts` (U05-11); M-UI-06 | fixed in 0dbbc6c (#28), released in 1.0.1 (verdict 2026-12-05-d241891) |

Info from the scoped review of b51954a (no test): the usage-access button is named only "Open" (Android); the names
"Open sleep diary ›" and "‹ Settings" include the chevron character; the diary's "Clear all" confirmation is only a new
text on the focused button; the diary back button (84 × 36) and the sheet close buttons (40 × 40) are below 44 px (above
the 24 px of WCAG 2.5.8); the debug panel's tabs have no `aria-controls` or arrow keys, and its selected chips, "Go" and
speed badge are white on `--sr-color-accent-strong` at 3.33:1 (web preview only).

Info from the review of b2dcac5 (no test): `data_extraction_rules.xml` has no `<device-transfer>` section (05); the
collapsed debug chip covers part of the painted clock at 360 × 800 (04, web preview only). E-MOT-04 was inconclusive on
the shared machine (CPU at 81–100 % from other sessions); on an idle machine at b516b05 (load 4 % before the run) four
scenes hold 60 fps and sleep fails (QA-016, fixed in d8f7cd4). Fixed since: the Gradle checksum (6dbba41), `npx cap
sync` in CI (6ec301e), and the sleep scene's layout on every frame (02's composited breathing, dfc5e8e: CDP
`Performance.getMetrics` gives 2.0 layouts/s in sleep against 60.1 at b956a8e, and 3.7–9.0 style recalculations/s per
scene against about 60; the same change cost frames in sleep at 4× CPU throttling, QA-016).

Info from the release validations of 44f85a7 and d241891 (APKs 1.0.0 and 1.0.1, verdicts 2026-12-05-44f85a7 and
2026-12-05-d241891; no test):
- The private denylist matches a public brand domain in the list of Internet top-level domains that AndroidX embeds
  (4 copies in classes.dex, unchanged in 1.0.1). This is third-party data. The release check accepts exactly these
  positions.
- Closed by docs batch 7 (7d9f99d): ARCHITECTURE §10 names the app's own signature-level
  `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`; PROJECT (AC2.4, AC8.2, glossary) and ARCHITECTURE (`PLAN_DAYS`, ADR-022)
  say 90 days; Android Back is AC9.5 and is described in ARCHITECTURE §9.

QA-001…QA-004 were confirmed fixed with `QA_STRICT=1` against `main` fe20fe1, QA-005 against 731ba3e and QA-013 against
5be1bb5, QA-012 against ee4931e (E-WRD-07 and E-DBG-09, 10 of 10), QA-007, QA-008 and QA-011 against fd45e57
(E-A11Y-07, E-A11Y-08 and E-DIA-08, 15 of 15), QA-009 against 792089f (E-A11Y-09, 5 of 5) and QA-015 against a19929e
(E-WRD-09 strict; the same test fails at b956a8e); their tests now run as normal tests. QA-016 was accepted against
d8f7cd4 in a quiet window (E-MOT-04 sleep 59.3–60.0 fps in 11 of 11 runs; b516b05 interleaved 51.7–55.7). QA-014 was
confirmed by reading 6ec301e (Actions cannot run). An
open defect keeps its marker until the fix merges; then the test passes, Playwright reports "expected to fail", and QA
removes the marker after a `QA_STRICT=1` run against the fix SHA.

Open questions and risks (owner of the decision in brackets):
- Q-L3 [01] "Reset local data" (debug panel) erases the whole database, so it also forgets the chosen language; E-LNG-09
  holds that behaviour (an assumption, not written in PROJECT.md).
- R-QA-6 [05] Known limit, accepted for now (supervisor, 2026-12-04; from 05's emulator work; ARCHITECTURE §8): after a
  hard crash or a power loss in the middle of a write, the WebView's IndexedDB (LevelDB) log can keep a torn record, and
  Chromium keeps appending to the same log, so later writes in that 32 KiB block are dropped again at every start until
  the block fills. M-DAT-01 checks it on a real phone.
- Closed with F12 and ADR-020: Q-L1 (no hook for the language control: the tests find it by role and by the endonyms
  "English" and "Tiếng Việt" of AC12.1; setting `language`, contract `LANGUAGE_SETTING`), Q-L2 (AC12.2: Vietnamese when
  the device lists Vietnamese before English), Q-L4 (AC12.3/AC12.4: the toast's time is chrome, the app name stays) and
  Q-L5 (AC12.3: the notification channel's name and description follow the UI language; the launcher label is the
  app name).
- Closed: R-QA-1 (VIBRATE: allowed by the supervisor on 2026-12-04; AC9.4 lists it, 05 adds it to the manifest), R-QA-2
  (raster art against the old 400 KB budget; PROJECT §6 now sets code, image and APK budgets), R-QA-3 (the e2e port is
  now `E2E_PORT`, playwright.config.ts), R-QA-4 (the `data-reaction` hook shipped in 8532940; E-INT-01/02 now catch a
  reaction that wakes him in the sleep scene, NC-15) and R-QA-5 (web notifier skipping items at ×600; fixed by the
  catch-up window, unit test in `web-notifier.test.ts`).

## 8. Test hooks

Contract hooks are in `src/contracts/conventions.ts` (`TEST_IDS`). Hooks an area shipped outside the contract and
hooks QA proposed are listed in `tests/e2e/support/hooks.ts`.

| Hook | Owner | Status | Used by |
|---|---|---|---|
| `notify-<category>` (`role=switch` checkbox), `notification-status`, `notification-allow`, `exact-alarm-warning`, `test-notification`, `usage-status`, `usage-access`, `open-diary`, `reset-outfit`, `app-version`, `diary-list` (`li[data-night]`), `diary-clear` | 05 | shipped | E-SET-*, E-NTF-07, E-DIA-* |
| Debug panel: `<details data-testid="debug-panel">` with tabs `[role=tab][data-tab=time\|plan\|diary\|app]`; `button[data-scene]`, `[data-speed]`, `[data-action=now\|next-scene\|next-notification\|run-diary\|clear-events\|clear-diary\|reset]`, `[data-notify=<category>]`, `[data-preset=<id>]`; `debug-datetime`, `debug-plan` (`[data-id]` rows), `debug-diary-entries`, `debug-diary-status`, `debug-seed`, `debug-link` | 04 | shipped | E-DBG-*, E-NTF-04/08, E-DIA-06 |
| `data-reaction="<id>"` on the character root while a reaction plays | 02 (T23) | shipped (8532940) | E-INT-01, E-INT-02, E-INT-04 |
| `wardrobe-note`: the note in the wardrobe sheet for special poses (ADR-018) | 02 (T24) | shipped (8532940) | E-WRD-04 |
| Onboarding: `onboarding` (the dialog), `onboarding-next`, `onboarding-skip` | 05 | shipped | E-A11Y-07, E-A11Y-08 |
| `scene-clock` on a `<time datetime="YYYY-MM-DDTHH:MM">` (visually hidden in the box of the painted clock face) | 03 (T33) | shipped (731ba3e; full datetime and face box since bc79997) | E-SCN-09, E-LAY-02/06 (clock box) |
| Language control: no hook; a `role=radiogroup` named by its heading with native radios, found by role and the endonyms "English" / "Tiếng Việt" (AC12.1; a select or toggle buttons would also be found); setting `language` (`LANGUAGE_SETTING`) | 05 (control), 01 (setting) | shipped (792089f); hook not needed (Q-L1 closed) | E-LNG-03, E-LNG-04, E-LNG-09 |

## 9. Gates
- **G2 (core, web):** every active e2e test passes; the pending tests of T21–T24 (02) and T30–T33 (03) are enabled and
  pass; the required unit tests of those tasks exist; the owner reviews V-01/V-02 on localhost; QA verdict PASS.
- **G3 (Android):** E-STA-03 and E-STA-04 pass (active since 16fcc35); device checklist items M-INS, M-ONB, M-NTF, M-DIA, M-PRV,
  M-APK, M-UPG and M-DAT pass on a phone or an emulator, M-APK-02, M-APK-03 and M-DAT-01 on a real phone (a loss within
  the known limit R-QA-6 is recorded, not failed); QA verdict PASS.
- **G4 (release):** the release check of the signed APK passes (QA README §3.10; 1.0.1: verdict 2026-12-05-d241891,
  replacing 1.0.0); M-REL-01 (with M-UI-06, Back) and a repeat of M-NTF-01, M-NTF-02 and M-DIA-02 on the owner's phone
  with the signed APK. The APK is delivered as a local file (owner decision 2026-12-05) and, since 2026-12-06, also
  published as GitHub Release `v1.0.1` (tag on d241891, created by the owner's account; the APK is the only asset). A
  published asset must be the validated file: the supervisor verified that the public download is byte-identical
  (SHA-256 `62700dad…46ce`, as in the verdict).

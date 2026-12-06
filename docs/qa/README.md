# QA validation procedure

Owner: session 06 (QA & release). Run for every SHA the supervisor sends (ARCHITECTURE ADR-010, PROGRESS §5 step 4).
QA never fixes product code: findings go to the supervisor with the owning area. The result is a verdict file
`docs/qa/<yyyy-mm-dd>-<sha7>.md`, committed on the QA branch.

Commands are for PowerShell on the development machine; `<sha>` is the full 40-character SHA, `<prev>` the last SHA
with a PASS verdict. Work folders live outside the repository (`$env:TEMP`); nothing is pushed and no network git is
used (AGENTS.md §8).

## 1. Inputs
- Full SHA and branch from the supervisor, and what the change is meant to do (task ids).
- The previous validated SHA (`<prev>`) for the diff review.
- `docs/TEST_PLAN.md` for what must pass at this gate.

## 2. Setup
```powershell
$sha  = '<sha>'; $sha7 = $sha.Substring(0, 7); $prev = '<prev>'
$work = Join-Path $env:TEMP "sr-qa-$sha7"          # snapshot root, outside the repository
git cat-file -t $sha                                 # must print "commit"
git merge-base --is-ancestor $prev $sha; $LASTEXITCODE   # 0 = the SHA builds on the last validated one
```

## 3. Checks

### 3.1 History, identity and private denylist (linked worktree at the SHA)
A `git archive` snapshot has no history and no private list, so this check runs in a temporary linked worktree:
```powershell
git log --format='%H %an <%ae> | %cn <%ce>' $sha    # every author and committer: QuocThai254 noreply (or GitHub's own noreply)
$wt = Join-Path $env:TEMP "sr-qa-wt-$sha7"
git worktree add --detach $wt $sha
Push-Location $wt; node scripts/check-denylist.mjs; $LASTEXITCODE; Pop-Location   # files + every commit message and identity
git worktree remove --force $wt; git worktree prune
```
Expected: one identity only; `check:denylist OK` with the main checkout's private rules counted (`main worktree N`).
Note: `git log --all` also lists the app's local `refs/copilot/checkpoints/*`, which carry other identities (the app's
own, and in one early checkpoint a work identity); they are local only and must never be pushed (explicit branches
only, never `--mirror`). Check the history of the SHA, not `--all`, and every branch and tag:
`git log --branches --tags --format='%an <%ae> | %cn <%ce>' | Sort-Object -Unique` (expected: QuocThai254 only).

### 3.2 Clean snapshot, install, verify
```powershell
git archive --format=zip -o "$work.zip" $sha
Expand-Archive "$work.zip" $work; Set-Location $work
$lock = (Get-FileHash package-lock.json).Hash
npm ci                                               # through the preconfigured proxy; record the duration
(Get-FileHash package-lock.json).Hash -eq $lock      # True: npm ci did not touch the lockfile
npm run verify                                       # lint, format, typecheck, unit tests, build, guards
```
Record: lint and typecheck clean; unit tests passed/total; `check:size` (code ≤ 150 KB gzip, each image ≤ 350 KB, all
images ≤ 6 MB); guard lines. Check that the unit tests required by TEST_PLAN §4 for the merged tasks exist and run.

### 3.3 End-to-end
```powershell
npm run e2e                                          # Playwright on 127.0.0.1:4173 (Edge locally)
$env:E2E_PORT='4391'; npm run e2e                    # the same on another port when 4173 is busy
```
Record passed / skipped (pending) / expected-to-fail counts and the ids of any failure. The server is always a fresh
build of the snapshot; a busy port fails the run instead of reusing another checkout's server. Also run the QA
branch's suite over the snapshot (`git archive <tip> tests/e2e`, replacing the folder): the SHA's own copy of the suite
may predate fixes it contains (a `knownDefect` test that now passes counts as unexpected). Before calling a failure a
product defect, reproduce it (`--repeat-each` under the usual load) and look at what differs; a pixel comparison must
wait until its region stops changing (images load lazily, transitions run) and carry a control that proves the
screenshot would see the defect (E-LAY-08).
Then:
- `$env:QA_STRICT='1'; npx playwright test` — pending tests that now pass belong to merged features: enable them
  (remove `notLanded`) on the QA branch; known defects that now pass are fixed: remove `knownDefect`. Record both lists.
- `node tests/e2e/perf-run.ts` — one command for the performance group on a quiet machine: it samples the CPU load
  for 10 s and stops (exit 2) when the median is above 25 % (`--force` measures anyway), runs E-MOT-04 three times per
  scene (`--repeat N`) and E-MOT-06 once with one worker on `E2E_PORT` (default 4186), and prints fps per run with the
  median and best per scene, the cold-start lines and the load during the run; the verdict uses the medians (exit 0
  pass, 1 fail, 3 inconclusive when the load during the run passed 40 %). The same tests run by hand with
  `$env:QA_PERF='1'; npx playwright test -g "@perf" --workers=1` — fps per scene (E-MOT-04, AC3.3) and the cold start
  of the preview (E-MOT-06: median of 5 cold starts to a painted stage ≤ 2.5 s at 4× CPU throttling, AC9.2 proxy), on
  an otherwise idle machine; note the CPU load when other work runs. On a busy machine fps is inconclusive (the same SHA
  passed and failed all five scenes within minutes): record it as such and add load-independent work counts per scene
  (layouts and style recalculations per second from CDP `Performance.getMetrics`). A scene that fails on a quiet machine
  is reproduced alone, measured with the same suite at the last SHA that passed, and measured again with one layer at a
  time switched off by an injected style sheet in a throwaway probe outside the repository: the layer that brings the
  frame rate back names the owning area (QA-016). The perf tests run with the configured tracing
  (`trace: 'retain-on-failure'` records every test): its screencast captures every frame, so the gate is stricter than a
  phone, and it stays on for the gates (supervisor decision, 2026-12-04). A run with `--trace off` only tells such a
  capture cost from the app's own (b516b05: sleep 52 fps traced, 60 without).
- Visual work: `$env:QA_SHOTS_DIR='<session files>\shots\<sha7>'; npx playwright test visual --workers=1` — screenshots
  for the owner and the supervisor (never inside the repository).

### 3.4 Guards and negative controls
When a guard, a test hook or the e2e suite changed, show that the checks still fail on bad input, in the snapshot:
```powershell
Set-Content leak.txt ('ghp_' + 'a' * 36); npm run check:denylist; $LASTEXITCODE; Remove-Item leak.txt   # expect 1
node scripts/check-size.mjs --max-code-kb 50; $LASTEXITCODE                                            # expect 1
```
Read `$LASTEXITCODE` right after the command; piping the output through `Select-Object -First` can stop the command
early and hide its exit code. An unknown flag of `check-size.mjs` falls back to the default budget, so use the flags of
its usage line. Lockfile guard: add `"resolved": "https://registry.example.com/x.tgz"` to a package entry of
`package-lock.json`, run `npm run check:lockfile` (expect 1), restore the file. For e2e changes, apply one deliberate
defect at a time to a copy of the snapshot, show that the test fails, then discard the copy. A positive control (PC)
applies the intended behaviour of a pending feature and must pass, so the test does not block the feature when it lands.
Run the controls of pending tests with `QA_STRICT=1`. Controls so far:

| Control | Deliberate defect | Test that must fail |
|---|---|---|
| NC-01 | tick every 10 s instead of 1 s (`src/main.ts`) | E-SCN-03 |
| NC-02 | no re-tick when the page becomes visible | E-SCN-06 |
| NC-03 | wardrobe pick expires one hour late | E-WRD-03 |
| NC-04 | afternoon notifications start at 18:00 (`src/core/planner.ts`) | E-NTF-02 |
| NC-05 | one character changed in the evening line (`src/content/content.vi.json`) | E-INT-01, E-SMK-02 |
| NC-06 | stage 92 % wide on phones | E-LAY-01 |
| NC-07 | animations keep running while hidden (since a19929e: the rig's breathing is not removed while paused) | E-MOT-03 |
| NC-08 | a large looping sway despite reduced motion (since a19929e: on the rig) | E-MOT-01 |
| NC-09 | reduced-motion preference ignored | E-MOT-02 |
| NC-10 | a `fetch` to an external host | E-NTF-01 (guard: CSP violation), E-STA-02 |
| NC-11 | `innerHTML` for the bubble text | E-STA-01 |
| NC-12 | debug panel loaded in the Android build | E-BLD-01 |
| NC-13 | debug URL parameters read in the Android build | E-BLD-02 |
| NC-14 | toolbar buttons without a name | E-A11Y-01 |
| NC-15 | only hops in the sleep scene (`src/core/interactions.ts`) | E-INT-01 sleep ("reaction while asleep", with the `data-reaction` hook since 8532940) |
| NC-16 | quiet period 10 min instead of 20 (`DEFAULT_SLEEP_DETECT_CONFIG`) | E-DIA-02 |
| NC-17 | earliest sleep start 12:00 instead of 18:00 | E-DIA-02 (untouched since the afternoon) |
| NC-18 | a new IndexedDB database on every start (nothing persists) | E-WRD-05, E-SET-04, E-DIA-05 |
| NC-19 | main.ts claims `notificationPrefs` but does not re-sync the plan | E-NTF-07 |
| NC-20 | both afternoon draws of a day use the same message | E-NTF-03 |
| NC-21 | lunch never in the kitchen | E-SCN-08 |
| NC-22 | reactions without a line | E-INT-03 |
| NC-23 | the "Asleep 23:10" preset actually locks at 23:50 | E-DIA-06 (the expectation is independent of the preset) |
| NC-24 | the scene clock never updates after the first render | E-SCN-09 |
| NC-25 | an analog clock (`scene-clock`, `datetime`) whose `datetime` never updates | E-SCN-09 |
| PC-01 | an analog clock with a correct `datetime` and no digits in its text | E-SCN-09 must pass |
| NC-26 | the INTERNET removal entry removes another name | E-STA-03 (INTERNET removed explicitly) |
| NC-27 | `<uses-permission android:name="android.permission.INTERNET" />` | E-STA-03 |
| NC-28 | ACCESS_FINE_LOCATION requested (multi-line tag) | E-STA-03 |
| NC-29 | an exported service | E-STA-03 |
| PC-02 | VIBRATE requested, a permission inside an XML comment | E-STA-03 must pass |
| NC-30 | special poses show `wardrobe-note` but a pick still applies (strict) | E-WRD-04 |
| PC-03 | special poses show `wardrobe-note` and ignore picks (strict) | E-WRD-04 must pass |
| — | QA-005 fix `.sr-sheet { z-index: 2 }` (positive) / no fix (negative) | E-LAY-08 passes / fails |
| PC-04 | onboarding: the button is enabled before `focus()` (QA-007 fix, strict) | E-A11Y-07 must pass |
| PC-05 | onboarding: Tab and Shift+Tab cycle through its buttons (QA-008 fix, strict) | E-A11Y-08 must pass |
| PC-06 | diary value with `lang="vi"` (QA-009 fix, strict) | E-A11Y-09 must pass |
| PC-07 | read-only connection closes on `versionchange` (QA-011 fix, strict) | E-DIA-08 must pass |
| PC-08 | a saved `debugClock` offset is used only when it is a finite number (QA-012 fix, strict) | E-DBG-09 must pass |
| PC-09 | a pick whose end `Date.parse` cannot read counts as ended (QA-012 fix, strict) | E-WRD-07 must pass |
| NC-31 | the read-only fallback clears the diary | E-DIA-07 (nothing is deleted) |
| NC-32 | the open app does not close its connection on `versionchange` | E-DIA-07 (the app gives way) |
| NC-33 | no ambient layer (`.sr-fx` not displayed; the wall clock still ticks) | E-MOT-05, all six places (the E-MOT-05 of a19929e, which hid the SVG with `visibility`, passed all six: the character's sprite layers stay visible and his motion counted) |
| NC-34 | ambient CSS animations paused | E-MOT-05 (five of six places; the sixth still moves through script-driven overlays) |
| NC-35 | the `scene-clock` box (the painted face) moved 30 % left of the screen | E-LAY-02 at all three sizes (scene clock: left edge) |
| PC-10 | `scene-clock` `datetime` as `YYYY-MM-DDTHH:MM` on 731ba3e (QA-013 fix, strict; landed as bc79997) | E-SCN-09 must pass |
| NC-36 | the favicon link points to a missing file (the preview answers with its HTML page) | E-SMK-03 (content type) |
| NC-37 | the 512 px manifest icon points to the 192 px file | E-SMK-03 (declared size) |
| NC-38 | `--sr-z-bubble` 35: the bubble above the sheets again (QA-005) | E-LAY-08 (the bubble paints over the open sheet) |
| NC-39 | `.sr-sheet` without its `z-index` | E-LAY-08 (the bubble paints over the open sheet) |
| NC-40 | `swipeMaxMs` 150: the app sees the stamped 200 ms swipes as drags | E-INT-02, E-INT-04 |
| PC-11 | `swipeMaxMs` 400 | E-INT-02 and E-INT-04 must pass (the app sees 200 ms, however busy the machine) |
| NC-41 | the stage without `isolation: isolate` | E-LAY-09 (a scene layer paints over the toolbar); E-LAY-08 still passes: the bubble is not in the stage |
| PC-12 | the painting revealed 1.5 s after its decode (a busy phone) | E-MOT-01 must pass; the previous E-MOT-01 (fixed 800 ms wait) failed it 5 of 5 |
| NC-42 | the stored-pick guard accepts any outfit id (`src/app/outfit-override.ts`) | E-WRD-08 (the removed `ao-dai` shows instead of the morning hoodie) |
| NC-43 | the guard reads a removed outfit as none but never clears it | E-WRD-08 (the stale pick stays stored) |
| NC-44 | the product at fce629a (before the language wiring 8ae5c84 and the painting texts 37659a0) under the suite of the 8ae5c84 tip, `QA_STRICT=1` | E-LNG-02 (`lang="en"`), E-LNG-04 and E-LNG-09 (the saved language is ignored), E-LNG-05 toolbar ("Settings", "Wardrobe"), scene ("Quiet street in the morning") and in-app notification ("now") |
| NC-45 | the product at 8ae5c84 (before 05's picker and strings, 792089f) under the final suite, `QA_STRICT=1` | E-LNG-03 (no "Tiếng Việt" in Settings), E-LNG-05 Settings, sleep diary and first-run dialog |
| NC-46 | one Vietnamese Settings string back in English (`reminders: 'Reminders'`) | E-LNG-05 settings (the loanword allow-list does not hide it) |
| NC-47 | outfit cards in a special pose without `aria-disabled` (QA-015) | E-WRD-09 |
| NC-48 | outfit cards in a special pose without `aria-describedby` on the note | E-WRD-09 |
| NC-49 | a tap on an unavailable card picks the outfit and closes the sheet | E-WRD-09 |
| NC-50 | the product at b956a8e (before 02's QA-015 fix and strings) under the suite of the a19929e tip, `QA_STRICT=1` | E-WRD-09 (QA-015), E-LNG-05 wardrobe and character; E-WRD-04 and E-NET-01 still pass |
| NC-51 | `PLAN_DAYS` 30 instead of AC2.4's 90 | E-NTF-08 (44f85a7's version read `PLAN_DAYS` and passed) |
| NC-R01…R14 | synthetic release APKs (§3.10), one defect each: debug certificate; v1 signature only; debuggable; allowBackup true; INTERNET; location permission; exported receiver; versionCode 10001; resources.arsc misaligned; resources.arsc compressed; one asset byte changed; a debug chunk with `sr-debug`; more than 15 MiB; a local user path in an asset | the release check (signature, certificate, badging, manifest, permissions, alignment, web assets, size, privacy scan); the clean synthetic APK (PC-R01) passes every check |

### 3.5 Security review of new code paths
`git diff --stat $prev $sha`, then read every changed file of `index.html`, `public/`, `src/`, `android/`,
`capacitor.config.ts`, `package.json`, `.github/`:
- CSP in `index.html` unchanged (E-NET-02) or changed with an ADR; no inline scripts.
- No network: no `fetch`/XHR/WebSocket/EventSource/beacon, no external URLs, scripts, fonts or images (E-STA-02 and the
  e2e guard); the service worker has no fetch handler and caches nothing remote.
- No dynamic HTML: text through `textContent`; no `innerHTML` with dynamic strings, `eval`, `new Function` (E-STA-01).
- Dependencies: any change to `package.json` or `package-lock.json` is made by 01, pinned exactly, MIT/ISC/BSD/Apache-2.0
  (E-STA-05), without registry URLs (`check:lockfile`); note the size impact and the reason.
- Contracts (`src/contracts/`) change only with the supervisor's approval; notification ids and day keys keep their
  format (AGENTS §7); areas import only `src/<area>/index.ts` or `src/contracts/`.
- App code never reads the time directly (lint rule); all times are local.
- Android: permissions limited to AC9.4 (E-STA-03, and `aapt2 dump permissions` on the APK), no INTERNET, `allowBackup`
  false, no cleartext traffic, only the launcher activity exported, usage events reduced to the six device-state types in
  native code (no package names cross the bridge), release keystore only in GitHub Secrets.
- Workflows: `permissions: contents: read` unless more is needed, no secrets in logs, GitHub-hosted runners only.
- Debug panel and debug parameters absent from the Android build (E-BLD-01, E-BLD-02).
- Logic, not only options: code that schedules, cancels or deletes (alarms, stored data) is traced at its edges: an item
  due now or a little late, a run during another run, a value written by an older or newer version, an unreadable
  stored value. (Validation #1 missed QA-006 by checking only the alarm options.)

### 3.6 Content, IP and privacy
- Every new image or binary file is opened and looked at: art is original, generated from the owner-approved concept
  and committed only as final WebP files with their metadata (ADR-017, AGENTS §15); the owner's reference photo and the
  concept sheet are never in the repository; third-party assets (fonts, art, sounds) only with a permissive licence
  recorded in `ATTRIBUTIONS.md` (E-STA-05 checks the npm packages).
- Vietnamese content: the owner's sentences verbatim (PROJECT AC2.2, AC4.3); no third-party character names.
- UI strings (F12): read every new or changed `strings.ts` in both languages. The Vietnamese chrome avoids second-person
  pronouns and calls the character "anh ấy" (AC12.5; `catalogs.test.ts` catches "bạn" only); the character's lines and
  the notification texts are in no catalogue (AC12.4); V-03 captures the sheets in both languages for the owner.
- No personal data, local paths, machine or account names, or company names (`check:denylist` with the private list, §3.1).

### 3.7 IndexedDB upgrade safety (AGENTS §7, ARCHITECTURE §8)
When the database version, a store or a stored field changes: the version is bumped; the migration is additive (no store
or field with user data deleted or renamed); a unit test opens the previous version with data, upgrades and finds the
data intact (U05-02); an older app opening the newer database keeps running read-only, deletes nothing and never blocks
a later upgrade, and an open app gives way to an upgrade in another tab (E-DIA-07, E-DIA-08). On a device: M-UPG-01 and
M-UPG-02 (TEST_PLAN §6).

### 3.8 Accessibility
`a11y.spec.ts` results (E-A11Y-01…09) and the status of the known defects; keyboard walk-through of any new UI (Tab,
Enter, Escape, visible focus), including dialogs not built on `createSheet` (focus on opening and after each step,
nothing behind them reachable); new controls have accessible names; Vietnamese text is marked `lang="vi"`. For a scoped
review, throwaway Playwright probes in the snapshot (never in the repository) print ARIA snapshots, target sizes, focus
rings, text contrast and the 320 px reflow of each new view.

### 3.9 Cost and limits
No paid service, account or sign-up; no analytics; code ≤ 150 KB gzip, each image ≤ 350 KB and all images ≤ 6 MB
(`check:size`); APK ≤ 15 MB (M-APK-01); workflows stay within the free GitHub plan for a public repository; servers bind
to 127.0.0.1 only (E-STA-06).

### 3.10 Android (from T43 on)
The Android-target web build is checked by the suite (E-BLD-*). For an APK candidate, run the device checklist items of
TEST_PLAN §6 that the change touches (all of them before G3 and G4) and record phone model, Android version and results.

A release candidate (the signed APK) gets a release check. All steps read the APK; nothing writes to it. The tools are
the SDK build-tools (apksigner, aapt2, zipalign) and the JDK of the local toolchain (QA's script lives outside the
repository). The checks:
- Identity: the APK's SHA-256 equals the one `npm run android:release` printed; size ≤ 15 MiB.
- `apksigner verify --verbose --print-certs`:
  - the APK verifies with v2 (enough from min SDK 24) and one signer;
  - the certificate SHA-256 is the release key's, not the debug certificate (checked by name, and against the digest
    of the toolchain's debug key);
  - the certificate's name is never written down; `--print-certs-pem` gives the validity.
- `aapt2 dump badging`:
  - package; versionName = `package.json`; versionCode = major × 10000 + minor × 100 + patch;
  - min and target SDK of `android/variables.gradle`;
  - the label in every locale, the launcher activity; not debuggable, not testOnly.
- `aapt2 dump permissions`: exactly the list of ARCHITECTURE §10 and no INTERNET. The app's own signature-level
  DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION is reported.
- `aapt2 dump xmltree --file AndroidManifest.xml`: allowBackup false; data-extraction rules; no cleartext traffic; only
  the launcher activity exported; every component with an intent filter sets `exported`.
- `zipalign -c -P 16 -v 4`: aligned; resources.arsc stored.
- Web assets:
  - after `npm ci` and `npm run android:sync` in a git-archive snapshot of the SHA, `assets/` equals that snapshot's
    `android/app/src/main/assets/` byte for byte;
  - extra files only from libraries (native-bridge.js of @capacitor/android, the ART profile);
  - no debug chunk, source map or `sr-debug`;
  - `capacitor.config.json` without a `server` block.
- Against the previous validated release: compare the two APKs entry by entry (name, size, CRC-32), with names compared
  case-sensitively (the release build shortens resource names, and some differ only in case). Every changed entry must
  be explained by the commits in between (1.0.1: only the manifest's version, `index.html` and the web chunks; the
  native side byte-identical). Diff the badging, permission, manifest and apksigner dumps of both releases.
- Privacy:
  - put the APK's entries into a temporary linked worktree at the SHA as untracked files: binary ones as string dumps,
    and names that differ only in case kept apart;
  - run `node scripts/check-denylist.mjs` there (it inherits the private list);
  - show a match's context only after masking it, again and again, until the denylist reports nothing in it;
  - accept a match only after review, by file, line and rule (1.0.0: AndroidX's list of Internet top-level domains).
- Controls: synthetic APKs built with aapt2 from the snapshot's assets, signed with throwaway keys, one defect each (§3.4).
- Also: `npm run verify` in the snapshot; the release-relevant e2e tests (E-BLD, E-STA, E-NET-02, E-NTF); check-denylist
  in the worktree at the SHA (history and private list).

## 4. Verdict
- **PASS** when every command of §3.1–§3.3 succeeds (expected failures only for listed known defects) and the SHA adds no
  Blocker or Major finding. A Major finding that is already listed in TEST_PLAN §7 with an owner and an approved fix, and
  that the SHA neither introduced nor worsened, is reported again but does not block. A Blocker always blocks.
- **FAIL** otherwise. Severities:
  - Blocker: a gate command fails; a Must AC is broken; data loss or an unsafe upgrade; a security or privacy problem
    (network request, secret, personal data, extra permission); a forbidden identity or term in the history.
  - Major: a Must AC partly broken; an accessibility barrier on a main flow; a missing required unit test for a merged
    task.
  - Minor: a Should/Could AC, a cosmetic or robustness issue, a flaky test with a known cause.
  - Info: notes and suggestions.
- Each finding has an id (`QA-NNN`, numbered across verdicts), the owning area, evidence (command, output, test id,
  screenshot path outside the repository) and the expected behaviour. Open findings are listed in TEST_PLAN §7.

### 4.1 Verdict file template (`docs/qa/<yyyy-mm-dd>-<sha7>.md`)
```markdown
# QA verdict <yyyy-mm-dd> <sha7>: PASS | FAIL

- SHA: <full sha> (branch <branch>); previous PASS: <prev sha7>; tasks: <ids>
- Environment: Windows, Node <version>, npm <version>, Playwright <version>, Edge <version>
- Snapshot: git archive; npm ci <duration>; lockfile unchanged: yes/no

## Results
| Check | Result |
|---|---|
| History and identity (§3.1) | |
| check:denylist in a linked worktree, private rules | |
| npm run verify: lint, format, typecheck | |
| Unit tests | passed/total |
| Build and check:size | code <KB> gzip; images <count>, <MB>, largest <KB> |
| npm run e2e | passed / pending / expected-to-fail; failures: |
| QA_STRICT run | pending tests now passing: ; defects now fixed: |
| Performance (@perf) | fps per scene; cold start (painted, settled) |
| Negative controls | |
| Security review (§3.5) | |
| Content, IP, privacy (§3.6) | |
| IndexedDB upgrade (§3.7) | n/a or result |
| Accessibility (§3.8) | |
| Cost and limits (§3.9) | |
| Android / device (§3.10) | n/a or results |

## Findings by owning area
| Id | Severity | Area | Finding | Evidence | Expected |
|---|---|---|---|---|---|

## Screenshots (outside the repository)
<paths>
```

## 5. Report, commit and clean up
1. Write the verdict file; commit only it (plus any e2e tests enabled in §3.3) on the QA branch:
   `git add docs/qa/<file>` → `git diff --cached --stat` → commit `qa: <sha7> PASS|FAIL`.
2. Report to the supervisor: verdict, verdict-file SHA, counts, findings by area, screenshot paths.
3. Clean up: leave the snapshot folder, `Remove-Item -Recurse -Force $work, "$work.zip"`, remove any temporary worktree
   (`git worktree remove`, `git worktree prune`), stop servers started for the run, delete temporary configs, and delete
   screenshots once they have been reviewed.

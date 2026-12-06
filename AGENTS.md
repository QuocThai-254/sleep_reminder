# AGENTS.md — rules for every agent working on Sleep Reminder

Read this file, `docs/PROJECT.md`, `docs/ARCHITECTURE.md` and `docs/PROGRESS.md` before you start.
The supervisor plans, reviews, integrates and pushes. Child sessions write code, tests and docs.

## 1. Language
- Everything in the repository is English: code, comments, docs, commit messages, and the English UI chrome.
- Exceptions: the character's speech lines and the notification texts are Vietnamese content (ADR-009); the
  owner's sentences are copied **verbatim** (same spelling, slang and casing; only trailing whitespace trimmed).
  The UI chrome also has a Vietnamese version (ADR-020): every chrome string lives in the area's
  `src/<area>/strings.ts` in both languages and is rendered inside `followLocale`; no hard-coded chrome text
  elsewhere. Vietnamese chrome: short and natural, no second-person pronoun ("bạn"), the character is "anh ấy".
- Talk to the owner in Vietnamese when they write to you directly.

## 2. Ownership
- Edit only the paths your session owns (ownership map in `docs/PROGRESS.md`).
- A change in another area's file needs the supervisor's approval and a note in `docs/PROGRESS.md` (work log).
- `package.json`, `package-lock.json`, `.npmrc`, tool configs and `src/main.ts` belong to session 01.
  Need a dependency or a wiring change? Ask the supervisor; 01 applies it.

## 3. Contracts first
- Shared types and entry points live in `src/contracts/` (owner: 01, changes approved by the supervisor).
- For a feature that spans areas, the first commit is the contract change; consumers build against it and ask before changing it.
- Never import another area's internals; import only its public entry point (`src/<area>/index.ts`) or `src/contracts/`.

## 4. Time
- Never call `new Date()` / `Date.now()` directly in app code. Use the injected `Clock` (`src/contracts/time.ts`) so the debug time travel and tests work.
  Exceptions: `src/core/clock.ts` and test files. ESLint enforces this.
- All schedule times are **local device time**. Day keys are `YYYY-MM-DD` in local time.

## 5. Evidence, not claims
Every report gives:
- commit SHAs (full) and the branch;
- the commands run and their results: `npm run lint`, `npm run typecheck`, `npm run test` (passed/total), `npm run build` (bundle sizes), `npm run e2e` (spec ids) as relevant;
- for visual work, screenshots saved **outside the repository** (your session files folder) with their paths.
"Should work" is not evidence.

## 6. Negative controls
Show that every new guard, check or test fails without the fix (run it against the old code or a deliberately broken input and paste the failure).

## 7. Data and upgrade safety
- IndexedDB changes come with a version bump and an additive migration, plus a test that opens the previous version with data, upgrades and finds the data intact.
- Never delete or rename a store or field that holds user data. Old app versions must not be able to destroy new data.
- Validate stored values when reading them: a value this version cannot use is treated as none. Clear it only when
  it is short-lived (a wardrobe pick, the debug clock); keep a value a newer version may have written (e.g. an
  unknown `language`).
- Notification ids and day keys are part of the contract; do not change their format.

## 8. Git
- Owner decision: everything touching this repository (commits, pushes, GitHub API calls, CI settings) uses only the
  owner's personal GitHub account **QuocThai254** (`QuocThai-254` on GitHub). Never use a work or company account,
  work e-mail, company tooling or company names for this project.
- Author identity is set in the repository config: `QuocThai254` with the GitHub noreply e-mail. Do not change it;
  do not set a global identity. Before your first commit run `git config user.email` and stop if it is not the
  noreply address. Every branch and tag must show only that identity
  (`git log --branches --tags --format='%an <%ae> | %cn <%ce>'`). The app keeps local checkpoint refs
  (`refs/copilot/checkpoints/*`) that may hold other identities, including a dropped first commit; they are local
  only. Nobody pushes `--mirror`, `--all` or `refs/copilot/*`: the supervisor pushes one explicit SHA to
  `refs/heads/main`.
- Each session works in its own git worktree on its own branch (session 01 works in the main checkout).
- Stage explicit paths only. Never use `git add -A`, `git add .` or `git commit -a`.
- Right before committing run `git diff --cached --stat` and check that only your own paths are staged.
- Small, focused commits with clear English messages (`area: what and why`). Keep the `Co-authored-by` trailer your tooling adds.
- **Never push.** Never force-push, rebase shared history, or delete branches you did not create. The supervisor pushes reviewed and validated SHAs.
- **No network git at all** (no `fetch`, `pull`, `push`, `ls-remote`, `clone`): on this machine network git would use a
  credential that is not the owner's. Everything is local: worktrees share one repository, and the supervisor keeps
  local `main` equal to what is published.
- To pick up new `main`: `git merge main` into your branch (resolve only your own files; ask if another area's file conflicts).
- Integration merges (session 01 only): merge the reviewed SHA, never a branch name, with an explicit message such as
  `git merge --no-ff -m "merge: character area (session 02)" <sha>`. App-generated worktree branch names carry a
  non-owner prefix, so no branch name may ever appear in a commit message.

## 9. Local only
- Dev servers bind to `127.0.0.1` only. No tunnels, no public sharing.
- No real external services, paid APIs, sign-ups or analytics in development or tests. Use local mocks and fakes.
- The app itself makes **no network requests** (CSP `default-src 'self'`; no CDN fonts or scripts).
- If a real secret exists on the machine (for example in an env file), blank it for every process you start. Never print tokens.

## 10. Compliance and denylist
- Original art and text only. Talking-pet apps are a reference for interaction style only: no third-party character names, art, sounds or UI.
- A new dependency needs an OSI licence compatible with MIT (MIT, ISC, BSD, Apache-2.0). Check it before installing and note it in your report.
- Never commit: secrets, tokens, keystores, local paths (Windows user folders, Unix home folders), machine or account names, real e-mail addresses, internal registry hosts, company names or internal tool names, the owner's reference photo.
- `npm run check:denylist` must pass. It scans tracked files, commit messages and author/committer identities, and it
  reads the untracked `.denylist.local` (one regex per line) from your worktree and from the main checkout, so every
  worktree inherits the private list. Matches are always masked in the output.

## 11. npm registry gotcha
- This development machine reaches npm only through an internal proxy; the public registry is blocked here. GitHub Actions uses the public registry.
- The repository `.npmrc` sets `omit-lockfile-registry-resolved=true`, so `package-lock.json` never contains registry URLs. Do not remove it.
- `npm run check:lockfile` fails if any registry host appears in the lockfile.
- Pin exact versions (`save-exact=true`). Only session 01 edits `package.json` / `package-lock.json`.

## 12. Browsers for tests
- Unit tests: Vitest + jsdom (+ fake-indexeddb). E2E: Playwright.
- Locally, Playwright uses the installed Edge browser (`channel: 'msedge'`) because browser downloads may be blocked; CI installs Chromium. Do not commit downloaded browsers.
- Each session runs e2e on its own port so worktrees never share a server: `$env:E2E_PORT = '<port>'; npm run e2e`
  (01: 4173, 02: 4182, 03: 4183, 04: 4184, 05: 4185, 06: 4186, supervisor: 4199). Playwright never reuses a running
  server (`reuseExistingServer: false`), so a busy port fails loudly instead of testing another branch.

## 13. Clean up
Stop your servers, delete temporary files, test output and config entries you created. Leave the worktree clean except for your commits.

## 14. Reports
Short: SHAs, what changed, evidence, decisions you took (with reasons), open risks, what you need. Ask early when a decision is needed.

## 15. Project-specific gotchas (append as discovered)
- The repository was empty at start; session 01 creates the first commit on `main` in the main checkout.
- `vite.config.ts` uses `base: './'` so the same build works on the local preview server and inside Capacitor.
- Web review is localhost only (owner decision 2026-12-04): `npm run dev` (http://127.0.0.1:5173/?debug=1) or
  `npm run build && npm run preview` (http://127.0.0.1:4173/). Nothing is published as a website.
- Art is raster (ADR-017): character sprites and backgrounds are generated from the owner-approved concept (kept
  outside the repo) and processed outside the repo; only final WebP files and their metadata are committed.
- The stage fills phones edge to edge; use the stage box and `--sr-safe-top/right/bottom/left` (src/styles/base.css)
  for anything near the screen edges.
- GitHub Actions may be unavailable (owner account billing); local verification and local Android builds are the gate.
- Android builds: `npm run android:sync` / `npm run android:build` / `npm run android:release` (scripts/android.mjs;
  JDK 21 + Android SDK via JAVA_HOME / ANDROID_HOME set per process). Never run the Capacitor CLI interactively or
  through `npx cap`: its telemetry is opt-out and sends usage data when it runs in an interactive terminal; the script
  runs it non-interactively from node_modules.
- Stop every dev server, preview server, emulator and Gradle daemon you start as soon as you no longer need it.
- Emulators: only session 05 runs one unless the supervisor assigns another port. Stop only the emulator you started
  (`adb -s emulator-<your port> emu kill`); never run `adb kill-server` while another session may use adb. The
  software-GPU emulator on this machine crashes now and then (exit 0xC0000005) after repeated reinstall + launch
  cycles; `-gpu host` does not work on the remote host.
- The Android tools (AGP, emulator, adb) may create `~/.android` (analytics settings, adb keys) even when
  `ANDROID_USER_HOME` points into the toolchain folder; delete it after builds and emulator runs, once no emulator is
  running.
- Git's default merge message contains the branch name (a blocked term here): every merge, including merges of `main`
  into your own branch, uses an explicit neutral `-m` message.
- The debug panel (`?debug=1`) must never ship in the Android build (`import.meta.env.VITE_TARGET === 'android'`).
- Release signing (`npm run android:release`): the keystore and its passwords come only from the four
  `ANDROID_KEY*` environment variables; the keystore file lives outside every git working tree. On Windows, Java tools
  such as keytool read command-line arguments in the ANSI code page, so a keystore path with letters outside it (for
  example ử, đ, ơ) fails as a keytool argument (Gradle reads the environment variable correctly).
- Releases: only the supervisor publishes GitHub Releases, with the owner's account. A published release asset is
  never replaced or re-uploaded (ADR-024): a change ships as a new version (higher versionCode, same key), and
  workflows never use `gh release upload --clobber`. `v*` tags are created only by publishing the release together
  with its validated APK, never pushed on their own: for a tag without a release, the CI release job (once Actions
  and the signing secrets exist) would create the release with its own, unvalidated build.
- E2E tests run as an English device (`locale: 'en-US'` in the config and the fixtures); a language test sets its own
  context locale. Tests that look for chrome text by name break when the UI follows a Vietnamese device.
- A snapshot whose `node_modules` is a junction to another checkout builds chunks with different hashed file names
  (the bundler resolves the real path; the code is the same). Compare build outputs byte for byte only between
  builds with their own `npm ci`.

# Handoff — Sleep Reminder

Use this folder to continue the project in a new chat or account.

## 1. State (2026-12-06)
- Released: version 1.0.1 (d241891) is built, signed and delivered as `sleep-reminder-v1.0.1.apk` in the owner's
  workbench folder, with a Vietnamese install guide next to it, and published as GitHub Release `v1.0.1` (the
  phone downloads it from the release page). The release key and its password are in the
  workbench `_keys` folder (outside every git tree; the owner backs it up). Rebuild with `npm run android:release`
  (README "Signed release APK"; `_keys\README.txt` lists the environment variables).
- Next releases: ARCHITECTURE §12 "Releases" and ADR-024 (a published APK is never replaced; every change is a new
  version with a higher versionCode and the same key). Outside the repository the owner has a Vietnamese
  step-by-step guide to publishing a release (the release web page, or `gh` with a fine-grained personal token) and
  an architecture PDF.
- Everything is free and needs no maintenance: no server, account or subscription; reminders are local exact
  alarms for the next 90 days, refilled on every open (ADR-022).
- Every QA finding so far is fixed (QA-001…016). Open: the owner's install and the device checklist on the real phone
  (TEST_PLAN §6: cold start, frame rate, Android 7–14 force-stop, battery savers, IndexedDB after a power loss).
- Web review is localhost only: `npm run dev` → http://127.0.0.1:5173/?debug=1, or
  `npm run build && npm run preview` → http://127.0.0.1:4173/ (the supervisor serves reviewed snapshots on 4321).
- GitHub Actions cannot start jobs until the owner resolves a billing lock on the GitHub account (PROGRESS Q6); not
  needed, since builds and releases run locally.

## 2. Key decisions
See ARCHITECTURE §14. Highlights: web app + Capacitor; local scheduled notifications (no server, no background
service); deterministic seeded days; raster art from the owner-approved concept with code-driven animation
(ADR-017); wardrobe picks shown in the stand pose (ADR-018); sleep diary from Android usage events read when the app
opens, 20-minute rule anchored at 00:20 (ADR-015); local-only IndexedDB; localhost review, no public website
(ADR-007); only the owner's personal account touches the repository (ADR-014); supervisor-only pushes by SHA.

## 3. Open items
See PROGRESS §6 (owner questions) and §7 (risks).

## 4. Lessons
- The dev machine reaches npm only through an internal proxy whose `latest` tags can point at pre-releases:
  always pin stable versions explicitly; keep registry URLs out of the lockfile.
- No JDK or Android SDK preinstalled; downloads work, so a portable Temurin JDK and the Android command-line tools
  live in the workbench toolchain folder outside the repository.
- The GitHub CLI token on the machine belongs to a different account; pushes use the owner's git credential.
- Child sessions need the owner to trust the repository and grant tool permissions before they can write files or
  run node/npm/git config; autopilot cannot ask, so it denies everything until then.
- The agent's bundled git injects a github.com credential helper (via `GIT_CONFIG_*` environment variables) that
  authenticates as an account that is not the owner's. The supervisor pushes and calls the GitHub API only with that
  injection removed, so Git Credential Manager supplies the owner's personal account; child sessions do no network git.
- Registering an empty repository makes the app create an "Initial commit" with the machine's global identity;
  it is deleted before the first real commit so only the QuocThai254 noreply identity appears in history.
- A username inside the `origin` URL makes the app unable to verify the project, so new sessions fail to start;
  keep `origin` plain and push to an explicit URL instead.
- App-generated worktree branch names carry a non-owner prefix: merge by SHA with explicit messages, never let a
  branch name into history (check:denylist scans commit messages and identities).

## 5. Starter prompt (paste into a new chat)
```text
You are the supervisor agent for the Sleep Reminder project (https://github.com/QuocThai-254/sleep_reminder).
Talk to me in Vietnamese; write everything in the repository in English (character lines and notifications are
Vietnamese content). Read AGENTS.md, docs/PROJECT.md, docs/ARCHITECTURE.md, docs/PROGRESS.md and
docs/handoff/README.md first. Continue from the task board in docs/PROGRESS.md: plan, spawn one child chat session
per area in autopilot (names "Sleep Reminder NN · <area>"), review every commit, have QA validate the exact SHA
from a clean snapshot, push only reviewed and validated SHAs to main with the QuocThai254 personal account, serve
the reviewed build on localhost for my review, keep the docs current and report to me with evidence, owner steps
and risks. Nothing company-related may appear anywhere in the repository or its history.
```

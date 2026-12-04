# Handoff — Sleep Reminder

Use this folder to continue the project in a new chat or account.

## 1. State (2026-12-04, night)
- G0 and G1 are published. G2 (web) and G3 (Android) are merged on local `main` (last integration 41713db;
  last published 3998cae): scene engine, Vietnamese content, planner, interactions, debug panel, IndexedDB storage,
  notifiers, sleep diary, raster chibi with 20 reactions and the wardrobe, painted scenes with live clocks and a
  lean cold start, Android project (no INTERNET permission, exact alarms, chibi icons), 7.80 MB debug APK.
- Owner feedback being applied: the outfit change is merged (ADR-021); the English/Vietnamese UI (F12, ADR-020) is
  in progress (core b494456; areas translate their own `strings.ts`; the supervisor reviews the Vietnamese).
- Open: QA findings QA-009/014/015, emulator cold-start re-measure, frame-rate check in a quiet window, owner
  approval of the localhost review, then the signed release (G4).
- Web review is localhost only: `npm run dev` → http://127.0.0.1:5173/?debug=1, or
  `npm run build && npm run preview` → http://127.0.0.1:4173/ (the supervisor serves reviewed snapshots on 4321).
- GitHub Actions cannot start jobs until the owner resolves a billing lock on the GitHub account (PROGRESS Q6).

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

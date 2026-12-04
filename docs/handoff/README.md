# Handoff — Sleep Reminder

Use this folder to continue the project in a new chat or account.

## 1. State (2026-12-03)
- Phase 0 done: `docs/PROJECT.md` (requirements, acceptance criteria), `docs/ARCHITECTURE.md` (stack, contracts,
  sleep-diary analysis, ADRs), `docs/PROGRESS.md` (board, gates, ownership, risks), `AGENTS.md` (rules).
- Next: G1 foundation (session 01), then sessions 02–06 in parallel.
- Live preview (after G1): https://quocthai-254.github.io/sleep_reminder/ (`?debug=1` for the debug panel).

## 2. Key decisions
See ARCHITECTURE §14. Highlights: web app + Capacitor; local scheduled notifications (no server, no background
service); deterministic seeded days; SVG chibi; sleep diary from Android usage events read when the app opens;
local-only IndexedDB; GitHub Pages/Actions/Releases; supervisor-only pushes by SHA.

## 3. Open items
See PROGRESS §6 (owner questions) and §7 (risks).

## 4. Lessons
- The dev machine reaches npm only through an internal proxy whose `latest` tags can point at pre-releases:
  always pin stable versions explicitly; keep registry URLs out of the lockfile.
- No JDK or Android SDK on the dev machine: Android builds run in GitHub Actions.
- The GitHub CLI token on the machine belongs to a different account; pushes use the owner's git credential.
- Child sessions need the owner to trust the repository and grant tool permissions before they can write files or
  run node/npm/git config; autopilot cannot ask, so it denies everything until then.
- The agent's bundled git injects a github.com credential helper (via `GIT_CONFIG_*` environment variables) that
  authenticates as an account that is not the owner's. The supervisor pushes and calls the GitHub API only with that
  injection removed, so Git Credential Manager supplies the owner's personal account; child sessions do no network git.
- Registering an empty repository makes the app create an "Initial commit" with the machine's global identity;
  it is deleted before the first real commit so only the QuocThai254 noreply identity appears in history.

## 5. Starter prompt (paste into a new chat)
```text
You are the supervisor agent for the Sleep Reminder project (https://github.com/QuocThai-254/sleep_reminder).
Talk to me in Vietnamese; write everything in the repository in English (character lines and notifications are
Vietnamese content). Read AGENTS.md, docs/PROJECT.md, docs/ARCHITECTURE.md, docs/PROGRESS.md and
docs/handoff/README.md first. Continue from the task board in docs/PROGRESS.md: plan, spawn one child chat session
per area (names "Sleep Reminder NN · <area>"), review every commit, have QA validate the exact SHA from a clean
snapshot, push only reviewed and validated SHAs to main using the QuocThai254 git account, verify the GitHub Pages
deploy, keep the docs current and report to me with links, evidence, owner steps and risks.
```

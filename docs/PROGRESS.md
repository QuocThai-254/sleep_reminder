# Sleep Reminder — Progress

Updated by the supervisor (applied by session 01). Status values: `todo`, `doing`, `review`, `qa`, `done`, `blocked`.

## 1. Milestone gates
| Gate | Status | Closing checks |
|---|---|---|
| G0 Docs | doing | PROJECT, ARCHITECTURE, PROGRESS, AGENTS, handoff committed and pushed |
| G1 Foundation | todo | `npm ci && npm run verify && npm run e2e` green locally and in CI; Pages serves the shell; guards fail on bad input (negative controls) |
| G2 Core (web) | todo | QA PASS on the merged SHA; Pages updated; owner can review every scene with `?debug=1` |
| G3 Integration (Android) | todo | QA PASS; CI builds the debug APK; device checklist items that can run on an emulator pass |
| G4 Release | todo | Owner approves the web preview; signed APK on GitHub Releases; user guide; owner confirms on the phone |

## 2. Task board
| Id | Task | Owner | Status | Evidence |
|---|---|---|---|---|
| T00 | Phase 0 docs (PROJECT, ARCHITECTURE, PROGRESS, AGENTS, handoff) | supervisor → 01 copies | doing | — |
| T01 | Repo bootstrap: identity, `.gitignore`, `.npmrc`, README | 01 | todo | — |
| T02 | Tooling: Vite, TS, ESLint (no-direct-Date rule), Prettier, Vitest, Playwright | 01 | todo | — |
| T03 | Contracts in `src/contracts/` exactly as ARCHITECTURE §5 | 01 | todo | — |
| T04 | Working stubs behind every entry point; `main.ts` composition; shell, bubble, toast | 01 | todo | — |
| T05 | Guards: `check:denylist`, `check:lockfile`, `check:size` with negative controls | 01 | todo | — |
| T06 | CI workflow and Pages workflow | 01 | todo | — |
| T10 | Clock with time travel, RNG, day keys | 04 | todo | — |
| T11 | Scene resolver + daily choices + boundary tests | 04 | todo | — |
| T12 | 150 notification messages + titles + reaction lines + fixed lines | supervisor draft → 04 copies and wires | review | Draft `src/content/content.vi.json` prepared outside the repo (sha256 `71a106d3a3c4885f53cdd546022965d43f26add1cafdbb2f3cbe1f3ba4308b05`): 3×50 messages, owner sentences #1 verbatim, no duplicates, max 82 chars, 20 reactions × 3 lines, fixed lines verbatim |
| T13 | Notification planner (30 days, afternoon times, no-repeat cycle) | 04 | todo | — |
| T14 | Interaction rules (`decideInteraction`) | 04 | todo | — |
| T15 | Debug panel (`?debug=1`) | 04 | todo | — |
| T20 | Chibi rig + parametric appearance (placeholder look) | 02 | todo | — |
| T21 | Five poses with idle animation | 02 | todo | — |
| T22 | Ten outfits in every pose + thumbnails | 02 | todo | — |
| T23 | Gesture/zone recognition + ≥ 12 reactions | 02 | todo | — |
| T24 | Wardrobe sheet | 02 | todo | — |
| T25 | App icon and splash art source | 02 | todo | — |
| T30 | Scene view, cross-fade, character placement per location/pose | 03 | todo | — |
| T31 | Bedroom (dark, morning, night-lamp) | 03 | todo | — |
| T32 | Street-morning, office, cafe, kitchen, night-food-street | 03 | todo | — |
| T33 | Real-time clock and ambient animations, reduced motion | 03 | todo | — |
| T40 | IndexedDB storage v1 + migration test harness | 05 | todo | — |
| T41 | Web notifier (toast + browser notification) | 05 | todo | — |
| T42 | Sleep-onset detection (pure) + tests | 05 | todo | — |
| T43 | Capacitor Android project, ScreenEvents plugin, Android notifier | 05 | todo | — |
| T44 | `runSleepDiary`, diary viewer, settings, onboarding | 05 | todo | — |
| T45 | `android.yml` debug APK artifact; no-INTERNET verification | 05 | todo | — |
| T50 | `docs/TEST_PLAN.md` traced to every acceptance criterion | 06 | todo | — |
| T51 | E2E suite for G2 | 06 | todo | — |
| T52 | Independent validation of each integration SHA | 06 | todo | — |
| T60 | Release: signing secrets, tag, GitHub Release, USER_GUIDE | supervisor + 05 + 06 | todo | — |

## 3. Ownership map
| Session | Area | Owns |
|---|---|---|
| supervisor | plan, review, push | `docs/PROJECT.md`, `docs/ARCHITECTURE.md`, `docs/PROGRESS.md`, `docs/handoff/**`, `AGENTS.md` (edited only by 01 on instruction) |
| 01 · Foundation | tooling, contracts, shell, CI/Pages, integration merges, docs scribe | `package.json`, `package-lock.json`, `.npmrc`, `.gitignore`, `.editorconfig`, `.prettier*`, `eslint.config.*`, `tsconfig*.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `index.html`, `README.md`, `ATTRIBUTIONS.md`, `src/main.ts`, `src/app/**`, `src/contracts/**`, `src/ui/shell/**`, `src/ui/bubble/**`, `src/ui/toast/**`, `src/styles/**`, `public/**` except `public/icons/**`, `scripts/**`, `.github/workflows/ci.yml`, `.github/workflows/pages.yml` |
| 02 · Character | chibi, outfits, poses, reactions, wardrobe, icon art | `src/character/**`, `src/ui/wardrobe/**`, `public/icons/**`, `docs/art/**` |
| 03 · Scenes | backgrounds, lighting, ambient animation, transitions | `src/scenes/**` |
| 04 · Schedule & content | clock, rng, scenes table, planner, messages, lines, interaction rules, debug panel | `src/core/**` except `src/core/sleep/**`, `src/content/**`, `src/ui/debug/**` |
| 05 · Android & data | storage, notifiers, sleep diary, Capacitor, native plugin, settings, onboarding, APK workflow | `capacitor.config.ts`, `android/**`, `src/platform/**`, `src/core/sleep/**`, `src/ui/settings/**`, `src/ui/onboarding/**`, `src/ui/diary/**`, `.github/workflows/android.yml`, `docs/USER_GUIDE.md` |
| 06 · QA & release | test plan, e2e, independent validation, release checklist | `docs/TEST_PLAN.md`, `docs/qa/**`, `tests/e2e/**` |

Initial stubs in every area folder are created by 01 and belong to the area owner from G1 on.
Unit tests live next to the code (`*.test.ts`) and belong to the code's owner.

## 4. Sessions
| Session | Name | Status |
|---|---|---|
| 01 | Sleep Reminder 01 · Foundation | spawned 2026-12-03; waiting for the owner (repository trust + tool permissions) |
| 02 | Sleep Reminder 02 · Character | after G1 |
| 03 | Sleep Reminder 03 · Scenes | after G1 |
| 04 | Sleep Reminder 04 · Schedule & content | after G1 |
| 05 | Sleep Reminder 05 · Android & data | after G1 |
| 06 | Sleep Reminder 06 · QA & release | after G1 |

## 5. Integration flow (ADR-010)
1. Author finishes a task on its branch, runs the verify commands and reports SHAs and evidence.
2. Supervisor reviews the diff (scope, logic, data, dependencies, denylist, docs).
3. Session 01 merges the reviewed branch tip into `main` (no fast-forward merge commit) in the main checkout and runs the verify commands.
4. Session 06 validates the merge SHA from a clean `git archive` snapshot outside the repository and records the verdict in `docs/qa/`.
5. Supervisor pushes that SHA (`git push origin <sha>:main`), checks CI and the Pages deploy, smoke-tests the live URL.

## 6. Open questions
| Id | Question | Default until answered |
|---|---|---|
| Q1 | Reference photo for the chibi | Received 2026-12-04; concept v1 shared; default look follows it unless the owner asks for changes |
| Q2 | Sleep diary privacy | Local only, opt-in usage access, viewer in Settings |
| Q3 | Morning 08:30–11:00 look | Hoodie + street-morning |
| Q4 | Approval to export the APK | Not exported until approved |

## 7. Risks
| Id | Risk | Mitigation |
|---|---|---|
| R1 | OEM battery savers delay or drop alarms | Exact allow-while-idle alarms, re-sync on every open, onboarding tip to disable battery optimisation |
| R2 | Usage events kept only a few days | Backfill 7 nights on each open; morning notification brings the user back daily |
| R3 | Phones without a lock screen or ROMs without keyguard events | No-lock heuristic (≥ 30 s screen-on) |
| R4 | Agent-drawn SVG art quality | Iterate with owner feedback on the web preview; parametric appearance |
| R5 | Public npm registry blocked on the dev machine | Proxy + `omit-lockfile-registry-resolved` + lockfile guard; CI uses the public registry |
| R6 | Public repository and Pages | No personal data in the repo; reference photo never committed |
| R7 | Exact-alarm permission revoked by the user | Plugin deletes exact alarms; the app re-syncs on resume and warns |
| R8 | No Java/Android SDK on the dev machine | APK built in GitHub Actions; local Android tooling only if needed |

## 8. Work log
| Date | Who | Entry |
|---|---|---|
| 2026-12-03 | supervisor | Phase 0: requirements analysed, docs drafted, stack and versions pinned, sleep-diary analysis (ARCHITECTURE §7). Repo was empty and public; npm only via internal proxy on the dev machine; no JDK/Android SDK locally. |
| 2026-12-03 | supervisor | Session 01 spawned. Blocked: child sessions run with "Ask every time" permissions and the repository is not yet trusted, so every write/exec is denied until the owner approves in the session. Decision: drop the app-created unpushed empty "Initial commit" (it carried a work e-mail) so the docs commit becomes the root under the noreply identity. Content draft T12 prepared outside the repo. |
| 2026-12-03 | supervisor | Lesson: before spawning child sessions, the owner must trust the repository and grant tool permissions (or use interactive mode and approve "allow for this session"). |
| 2026-12-04 | supervisor | Owner decision: the local checkout lives in the owner's personal workbench folder (not the app's default repos folder). Re-cloned and re-registered there; the first Foundation session was stopped before it changed anything and a new Foundation session took over in the new location. |
| 2026-12-04 | supervisor | Owner decisions: (1) sleep diary also logs sleep before 00:20 and uses a 20-minute quiet period (PROJECT AC7.1, ARCHITECTURE §7.4, ADR-015); (2) only the personal account QuocThai254 touches the repository, nothing company-related anywhere (AGENTS §8, ADR-014); (3) child sessions run in autopilot (ADR-016). |
| 2026-12-04 | supervisor | Owner sent the reference photo; concept sheet v1 generated and shared (kept outside the repository with the photo). Owner asked to review the web preview before anything is exported. |

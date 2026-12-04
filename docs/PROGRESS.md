# Sleep Reminder — Progress

Updated by the supervisor (applied by session 01). Status values: `todo`, `doing`, `review`, `qa`, `done`, `blocked`.

## 1. Milestone gates
| Gate | Status | Closing checks |
|---|---|---|
| G0 Docs | done | Phase 0 docs committed (root 7c49bc3) and pushed |
| G1 Foundation | done | Snapshot validation of 4ffb2be and 4d40b1c: `npm ci && npm run verify && npm run e2e` green (68/68 unit, 5/5 e2e), guard negative controls shown; pushed 4d40b1c. CI on GitHub could not start (account billing lock, owner action Q6) |
| G2 Core (web) | doing | QA PASS on the merged SHA; owner reviews every scene on localhost with `?debug=1` |
| G3 Integration (Android) | doing | QA PASS; debug APK builds locally (`./gradlew assembleDebug`); device checklist items that can run on an emulator pass |
| G4 Release | todo | Owner approves the localhost review; signed APK delivered; user guide; owner confirms on the phone |

## 2. Task board
| Id | Task | Owner | Status | Evidence |
|---|---|---|---|---|
| T00 | Phase 0 docs | supervisor → 01 | done | 7c49bc3 (hash-verified copy) |
| T01 | Repo bootstrap: identity, `.gitattributes`, `.gitignore`, `.npmrc`, README | 01 | done | 7c49bc3, da01826, e0174a2, d93bfe6 |
| T02 | Tooling: Vite, TS, ESLint (no-direct-Date rule), Prettier, Vitest, Playwright | 01 | done | da01826 |
| T03 | Contracts in `src/contracts/` (ARCHITECTURE §5, §5.1) | 01 | done | ed5e0f9 |
| T04 | Working stubs, `main.ts`, shell, bubble, toast | 01 | done | 83221b0 |
| T05 | Guards: denylist (+ private list inherited by worktrees, commit messages and identities), lockfile, size | 01 | done | 2446309, 4ffb2be, 7f69ef7, 4d40b1c |
| T06 | CI workflow (GitHub Pages removed: localhost review) | 01 | done | dc517b5, 487310f |
| T07 | Stage fills phones; safe-area variables | 01 | done | 39595fe |
| T08 | Design system tokens, Nunito font, polished toolbar/bubble/toast, image size budgets | 01 | doing | — |
| T10 | Clock with time travel, RNG, day keys | 04 | doing | — |
| T11 | Scene resolver + daily choices + boundary tests | 04 | doing | — |
| T12 | Content: 150 messages + titles + reaction lines + fixed lines (supervisor draft, canonical hash 95233c81…) | supervisor → 04 | doing | raw sha256 71a106d3… |
| T13 | Notification planner (30 days, afternoon times, no-repeat cycle) | 04 | doing | — |
| T14 | Interaction rules (`decideInteraction`) | 04 | doing | — |
| T15 | Debug panel (`?debug=1`) | 04 | doing | — |
| T20 | Raster sprites from the approved concept: stand × 10 outfits, 4 special poses, 5 hero reactions | 02 | doing | — |
| T21 | Sprite metadata (placement, face anchors, hit zones) | 02 | doing | — |
| T22 | CharacterController: idle loops, 20 reactions, overlays | 02 | doing | — |
| T23 | Gesture/zone recognizer | 02 | doing | — |
| T24 | Wardrobe sheet (stand-pose rule) | 02 | doing | — |
| T25 | App icon and `docs/art/CHARACTER.md` | 02 | doing | — |
| T30 | Raster backgrounds (bedroom ×3 lighting edits, street-morning, office, cafe, kitchen, night-food-street) | 03 | doing | — |
| T31 | Scene view, cross-fade, placement per (location, pose) | 03 | doing | — |
| T32 | Ambient overlays, live clock hands | 03 | doing | — |
| T40 | IndexedDB storage v1 + migration harness | 05 | doing | — |
| T41 | Web notifier (toast + browser notification, no skipped items at high speed) | 05 | doing | — |
| T42 | Sleep-onset detection (20-minute rule) + tests | 05 | doing | — |
| T43 | Capacitor Android project, ScreenEvents plugin, Android notifier, local toolchain | 05 | doing | — |
| T44 | `runSleepDiary`, diary viewer, settings, onboarding | 05 | doing | — |
| T45 | `android.yml`, local debug APK, no-INTERNET verification, USER_GUIDE | 05 | doing | — |
| T50 | `docs/TEST_PLAN.md` traced to every acceptance criterion | 06 | doing | — |
| T51 | E2E suite | 06 | doing | — |
| T52 | QA procedure + independent validation of each integration SHA | 06 | doing | — |
| T60 | Release: signing, APK delivery, user guide check | supervisor + 05 + 06 | todo | — |

## 3. Ownership map
| Session | Area | Owns |
|---|---|---|
| supervisor | plan, review, push | `docs/PROJECT.md`, `docs/ARCHITECTURE.md`, `docs/PROGRESS.md`, `docs/handoff/**`, `AGENTS.md` (edited only by 01 on instruction) |
| 01 · Foundation | tooling, contracts, shell, CI, integration merges, docs scribe | `package.json`, `package-lock.json`, `.npmrc`, `.gitignore`, `.gitattributes`, `.editorconfig`, `.prettier*`, `eslint.config.*`, `tsconfig*.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `index.html`, `README.md`, `ATTRIBUTIONS.md`, `src/main.ts`, `src/app/**`, `src/contracts/**`, `src/ui/shell/**`, `src/ui/bubble/**`, `src/ui/toast/**`, `src/styles/**`, `public/**` except `public/icons/**`, `scripts/**`, `.github/workflows/ci.yml` |
| 02 · Character | chibi sprites, animation, gestures, wardrobe, icon | `src/character/**`, `src/ui/wardrobe/**`, `src/assets/character/**`, `public/icons/**`, `docs/art/**` (approved cross-edit: icon entries in `public/manifest.webmanifest`) |
| 03 · Scenes | backgrounds, lighting, overlays, live clock, placement | `src/scenes/**`, `src/assets/scenes/**` |
| 04 · Schedule & content | clock, rng, scene table, planner, content, interaction rules, debug panel | `src/core/**` except `src/core/sleep/**`, `src/content/**`, `src/ui/debug/**` |
| 05 · Android & data | storage, notifiers, sleep diary, Capacitor, native plugin, settings, onboarding, APK | `capacitor.config.ts`, `android/**`, `src/platform/**`, `src/core/sleep/**`, `src/ui/settings/**`, `src/ui/onboarding/**`, `src/ui/diary/**`, `.github/workflows/android.yml`, `docs/USER_GUIDE.md` |
| 06 · QA & release | test plan, e2e, independent validation, release checklist | `docs/TEST_PLAN.md`, `docs/qa/**`, `tests/e2e/**` |

Unit tests live next to the code (`*.test.ts`) and belong to the code's owner.

## 4. Sessions
| Session | Name | Status |
|---|---|---|
| 01 | Sleep Reminder 01 · Foundation | running (T08) |
| 02 | Sleep Reminder 02 · Character | running |
| 03 | Sleep Reminder 03 · Scenes | running |
| 04 | Sleep Reminder 04 · Schedule & content | running |
| 05 | Sleep Reminder 05 · Android & data | running |
| 06 | Sleep Reminder 06 · QA & release | running |

## 5. Integration flow (ADR-010)
1. Author finishes a task on its branch, runs the verify commands and reports SHAs and evidence.
2. Supervisor reviews the diff (scope, logic, data, dependencies, denylist, docs).
3. Session 01 merges the reviewed SHA into local `main` with an explicit message (`git merge --no-ff -m "merge: <area> (session NN)" <sha>`; never a branch name in any message) and runs the verify commands.
4. Session 06 validates the merge SHA from a clean `git archive` snapshot outside the repository (plus check:denylist in a linked worktree at the SHA) and records the verdict in `docs/qa/`.
5. Supervisor runs the pre-push gate (identities, single root, messages, content, sizes) and pushes that SHA with the owner's personal account (`git push <personal url> <sha>:main`), then serves the reviewed build on 127.0.0.1 for the owner when a visible milestone lands.

## 6. Open questions
| Id | Question | Default until answered |
|---|---|---|
| Q1 | Reference photo for the chibi | Received; concept v1 approved by the owner (2026-12-04) |
| Q2 | Sleep diary privacy | Local only, opt-in usage access, viewer in Settings |
| Q3 | Morning 08:30–11:00 look | Hoodie + street-morning |
| Q4 | Approval to export the APK | Not exported until approved after the localhost review |
| Q5 | The repository is public; the chibi art derived from the owner's photo will be visible on GitHub | Keep public as created; the owner can switch it to private at any time (Actions stay free within the monthly quota) |
| Q6 | GitHub Actions jobs do not start: the owner's account is locked for a billing issue | Local verification and local APK builds are the gate until the owner resolves it in GitHub billing settings |

## 7. Risks
| Id | Risk | Mitigation |
|---|---|---|
| R1 | OEM battery savers delay or drop alarms | Exact allow-while-idle alarms, re-sync on every open, onboarding tip |
| R2 | Usage events kept only a few days | Backfill 7 nights on each open; morning notification brings the user back daily |
| R3 | Phones without a lock screen or ROMs without keyguard events | No-lock heuristic (≥ 30 s screen-on) |
| R4 | Consistency of generated raster art across outfits and poses | Always generate from the approved concept as reference; identical framing; owner review on localhost |
| R5 | Public npm registry blocked on the dev machine | Proxy + `omit-lockfile-registry-resolved` + lockfile guard |
| R6 | Public repository | No secrets or personal data except the consented chibi art; reference photo and concept never committed (Q5) |
| R7 | Exact-alarm permission revoked by the user | Plugin deletes exact alarms; the app re-syncs on resume and warns |
| R8 | No JDK/Android SDK preinstalled | Portable Temurin 21 + Android command-line tools in the workbench toolchain folder (outside the repo) |
| R9 | GitHub Actions blocked by the billing lock | Local gates; CI resumes once the owner fixes billing (Q6) |
| R10 | App-generated worktree branch names carry a work-account prefix | Merge by SHA with explicit messages; check:denylist scans commit messages and identities; supervisor pre-push gate |
| R11 | Raster art increases size | Budgets: code ≤ 150 KB gzip, each image ≤ 350 KB, all images ≤ 6 MB, APK ≤ 15 MB |

## 8. Work log
| Date | Who | Entry |
|---|---|---|
| 2026-12-03 | supervisor | Phase 0: requirements analysed, docs drafted, stack and versions pinned, sleep-diary analysis (ARCHITECTURE §7). Repo was empty and public; npm only via a proxy on the dev machine; no JDK/Android SDK locally. |
| 2026-12-03 | supervisor | First Foundation session blocked by repository trust and tool permissions (owner-only). The app-created empty "Initial commit" carried a non-owner identity and was dropped before the root commit. Content draft T12 prepared outside the repo. |
| 2026-12-04 | supervisor | Owner decisions: local checkout in the owner's workbench folder; sleep diary also logs sleep before 00:20 with a 20-minute quiet period (ADR-015); only the personal account QuocThai254 touches the repository (ADR-014); child sessions run in autopilot (ADR-016); web review on localhost only (ADR-007, GitHub Pages removed); the chibi follows the owner's photo and the approved concept, with raster art and code-driven animation (ADR-017). |
| 2026-12-04 | supervisor | G0/G1 pushed (7c49bc3..4ffb2be, then 4d40b1c) after independent snapshot validation. Agent git uses an injected credential that is not the owner's: pushes and API calls run with it removed so the owner's personal credential is used. GitHub Actions blocked by a billing lock on the owner's account (Q6). Sessions 02–06 spawned in parallel. |

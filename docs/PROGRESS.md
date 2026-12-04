# Sleep Reminder — Progress

Updated by the supervisor (applied by session 01). Status values: `todo`, `doing`, `review`, `qa`, `done`, `blocked`.

## 1. Milestone gates
| Gate | Status | Closing checks |
|---|---|---|
| G0 Docs | done | Phase 0 docs committed (root 7c49bc3) and pushed |
| G1 Foundation | done | Snapshot validation of 4ffb2be and 4d40b1c: `npm ci && npm run verify && npm run e2e` green (68/68 unit, 5/5 e2e), guard negative controls shown; pushed 4d40b1c. CI on GitHub could not start (account billing lock, owner action Q6) |
| G2 Core (web) | review | All web features merged on local main; owner preview served on 127.0.0.1 (40633c8); QA verdict on b2dcac5: FAIL only through a stale test marker (fixed in 41713db), no product blocker; owner feedback being applied: outfit change (done, 97d64e0) and the English/Vietnamese UI (F12, in progress) |
| G3 Integration (Android) | review | Android project merged; `npm run android:build` builds a 7.80 MB debug APK; emulator checks passed (exact alarms, reboot restore, usage events, no INTERNET, VIBRATE, icons, splash); lean cold start merged (b2dcac5, 300d79a); open: emulator re-measure, channel name in the UI language, device checklist |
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
| T08 | Design system tokens, Nunito font, polished toolbar/bubble/toast, image size budgets, token-only chrome CSS | 01 | done | cd34c38, ca81977, e3bff72, 4340f06, 42ed6f4 |
| T10 | Clock with time travel, RNG, day keys | 04 | done | a22f5e0 (merge b51954a) |
| T11 | Scene resolver + daily choices + boundary tests | 04 | done | 4d49602 |
| T12 | Content: 150 messages + titles + reaction lines + fixed lines (supervisor draft, canonical hash 95233c81…) | supervisor → 04 | done | 8da4976 |
| T13 | Notification planner (30 days, afternoon times, no-repeat cycle) | 04 | done | 1ee16f3 |
| T14 | Interaction rules (`decideInteraction`) | 04 | done | 512c23e |
| T15 | Debug panel (`?debug=1`) | 04 | done | 1c0fe1d |
| T20 | Raster sprites from the approved concept: stand × 10 outfits, 4 special poses, 5 hero reactions | 02 | done | 902b607 (merge efa5075) |
| T21 | Sprite metadata (placement, face anchors, hit zones) | 02 | done | 902b607 |
| T22 | CharacterController: idle loops, 20 reactions, overlays | 02 | done | ea263ba, 40183b9 (merge 8532940) |
| T23 | Gesture/zone recognizer | 02 | done | ea263ba, 014c718 |
| T24 | Wardrobe sheet (stand-pose rule) | 02 | done | 7778012 |
| T25 | App icon and `docs/art/CHARACTER.md`; Android launcher/splash/status icons | 02 + 05 | done | 751bc3e, 24d540a, 85a1e01; 05: b40a9fe, 3f9905c, 7a1d65d (merge 557cd32) |
| T30 | Raster backgrounds (bedroom ×3 lighting edits, street-morning, office, cafe, kitchen, night-food-street) | 03 | done | 2a983f5 (merge 731ba3e) |
| T31 | Scene view, cross-fade, placement per (location, pose) | 03 | done | 1bb40a2, b69d60d, bc79997 |
| T32 | Ambient overlays, live clock hands, swaying leaf shadows (no per-frame filter) | 03 | done | 1bb40a2, 70a6a44, 409724c, 0c74c3c, 9445503 (merge 300d79a) |
| T40 | IndexedDB storage v1 + migration harness | 05 | done | 52a7242 (merge 4715532) |
| T41 | Web notifier (toast + browser notification, no skipped items at high speed) | 05 | done | f6e28de |
| T42 | Sleep-onset detection (20-minute rule) + tests | 05 | done | 9009eda |
| T43 | Capacitor Android project, ScreenEvents plugin, Android notifier, local toolchain | 05 | done | b2ae0a1, 80b622b, 04fd586 (merge e3c030d) |
| T44 | `runSleepDiary`, diary viewer, settings, onboarding | 05 | done | 8fee6a9, 73ecbe8, 477388e |
| T45 | `android.yml`, local debug APK, no-INTERNET verification, USER_GUIDE | 05 | done | bea5ccf, 34f4e54, 3279e39 (VIBRATE), 3998cae (android scripts) |
| T50 | `docs/TEST_PLAN.md` traced to every acceptance criterion | 06 | done | 656e65c, 98762c1 |
| T51 | E2E suite | 06 | done | c7b9e0b, 189559c, 21967b3, 643462c (merge 16fcc35, 914f82a) |
| T52 | QA procedure + independent validation of each integration SHA | 06 | doing | 623ee76; b51954a and b2dcac5 validated (findings QA-001..015); E-LAY-08 deterministic, E-LAY-09 stacking guard (ac0cc46, merge fe0427c) |
| T09 | SETTINGS_CHANGED_EVENT contract + main.ts claim | 01 | done | a44d2f9, 9be70ec |
| T16 | QA fixes QA-001..005 (swipe-back, focus return, focus trap, lang=vi, bubble over sheets) | 01 | done | caa1986, 3537a6e, d00123e, fe20fe1, 282f56d |
| T17 | Tooling: E2E_PORT, no server reuse, 4 local workers, stage isolation, web icons out of the Android build | 01 | done | 20f3c3d, 4dac066, fbd5512, e4a2f6c |
| T18 | Lean cold start: first frame needs only the current painting and sprite; idle warm-up and prefetch | 02 + 03 | done | 806cf6d (merge b2dcac5), 0435897 (merge 300d79a), e6c2c43 (merge 97d64e0) |
| T53 | Owner's outfit change: no áo dài; `suit` without rose and tie; new `date-night` (ADR-021) | 02 | done | ef90080, 7db9672 (merge 97d64e0) |
| T54 | Stored-setting guards: unknown outfit id, unreadable `until`, invalid debug clock (QA-012) | 01 | done | f320bd0, ee4931e; markers removed b8fb3ea (merge 41713db) |
| T55 | UI language (F12): contract, i18n core, toolbar and sheets; main.ts wiring, toast, bubble `lang` | 01 | doing | b494456 |
| T56 | Wardrobe and outfit names in both languages; QA-015 (dimmed cards); sleep-scene layout per frame | 02 | doing | — |
| T57 | Scene descriptions (alt texts) in both languages | 03 | doing | — |
| T58 | Settings language control; settings, onboarding and diary strings; channel text; QA-007/008/009/011/014 | 05 | doing | 7665b7e, cdaeb06 |
| T59 | TEST_PLAN and e2e for the outfit change and the UI language | 06 | doing | — |
| T61 | Review of every Vietnamese UI string | supervisor | todo | — |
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
| 01 | Sleep Reminder 01 · Foundation | running (integration, UI language core and wiring, docs scribe) |
| 02 | Sleep Reminder 02 · Character | running (wardrobe strings, QA-015, sleep-scene layout) |
| 03 | Sleep Reminder 03 · Scenes | running (scene descriptions in both languages) |
| 04 | Sleep Reminder 04 · Schedule & content | done, standing by |
| 05 | Sleep Reminder 05 · Android & data | running (QA fixes, settings language control, channel text, emulator re-measure) |
| 06 | Sleep Reminder 06 · QA & release | running (language and outfit tests, validation) |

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
| R8 | No JDK/Android SDK preinstalled | Done: portable Temurin 21 + Android SDK 36 + emulator in the workbench toolchain folder (outside the repo); `npm run android:build` |
| R9 | GitHub Actions blocked by the billing lock | Local gates; CI resumes once the owner fixes billing (Q6) |
| R10 | App-generated worktree branch names carry a work-account prefix | Merge by SHA with explicit messages; check:denylist scans commit messages and identities; supervisor pre-push gate |
| R11 | Raster art increases size | Budgets: code ≤ 150 KB gzip, each image ≤ 350 KB, all images ≤ 6 MB, APK ≤ 15 MB. Measured: code 123 KB gz, 70 images 3.80 MB (largest 316 KB), debug APK 7.80 MB |
| R12 | Cold start with the art (20–35 s on a software-GPU emulator before the lean start) | First frame needs only the current painting and sprite, the rest loads on idle (T18); desktop at 4× CPU: first painting ≈ 0.6–0.9 s (E-MOT-06 budget 2.5 s); emulator re-measure and a real phone check pending |
| R13 | Quality of the Vietnamese UI copy | Typed catalogs with a build check (no missing keys, no "bạn"); the supervisor reviews every Vietnamese string before merging |
| R14 | Frame rate cannot be measured reliably on the shared dev machine | E-MOT-04 in a quiet window; real-phone check in the device checklist |

## 8. Work log
| Date | Who | Entry |
|---|---|---|
| 2026-12-03 | supervisor | Phase 0: requirements analysed, docs drafted, stack and versions pinned, sleep-diary analysis (ARCHITECTURE §7). Repo was empty and public; npm only via a proxy on the dev machine; no JDK/Android SDK locally. |
| 2026-12-03 | supervisor | First Foundation session blocked by repository trust and tool permissions (owner-only). The app-created empty "Initial commit" carried a non-owner identity and was dropped before the root commit. Content draft T12 prepared outside the repo. |
| 2026-12-04 | supervisor | Owner decisions: local checkout in the owner's workbench folder; sleep diary also logs sleep before 00:20 with a 20-minute quiet period (ADR-015); only the personal account QuocThai254 touches the repository (ADR-014); child sessions run in autopilot (ADR-016); web review on localhost only (ADR-007, GitHub Pages removed); the chibi follows the owner's photo and the approved concept, with raster art and code-driven animation (ADR-017). |
| 2026-12-04 | supervisor | G0/G1 pushed (7c49bc3..4ffb2be, then 4d40b1c) after independent snapshot validation. Agent git uses an injected credential that is not the owner's: pushes and API calls run with it removed so the owner's personal credential is used. GitHub Actions blocked by a billing lock on the owner's account (Q6). Sessions 02–06 spawned in parallel. |
| 2026-12-04 | supervisor | Integrated and published e3bff72, 9be70ec, b51954a (04 core + 05 web part), 3998cae (05 Android + scripts). Further merges on local main: VIBRATE (06dd382), sprites (efa5075), QA suite (16fcc35, 914f82a), QA fixes QA-001..005, scenes (731ba3e, 5be1bb5), character controller + wardrobe + icon (8532940), Android icons (557cd32), tooling (4dac066, e4a2f6c). QA validated b51954a; QA found and 01 fixed QA-001 (swipe-back) … QA-005. Capacitor CLI telemetry avoided by running it non-interactively. |
| 2026-12-04 | supervisor | Owner preview: reviewed snapshot 40633c8 served on 127.0.0.1:4321 (browser panel). Debug APK 7.80 MB with the art. Open: cold-start time with the art (02/03 defer preloads; 06 adds a startup check), QA verdict for the latest SHA, owner feedback. |
| 2026-12-04 | 06 | Cross-area edit approved by the supervisor: `playwright.config.ts` (01) pins `locale: 'en-US'`, so the suite stays English when 01's UI language switch follows a Vietnamese device. |
| 2026-12-04 | supervisor | Docs batch 3 (58558fc). Merges: #12 lean cold start of the character (b2dcac5), #13 scenes cold start, idle prefetch and leaf shadows (300d79a), #14 QA tip with the b2dcac5 verdict, deterministic E-LAY-08 and the E-LAY-09 stacking guard (fe0427c), #15 outfit change (97d64e0), #16 QA-012 markers (41713db). 01: token-only chrome CSS (42ed6f4), stored-setting guards (f320bd0, ee4931e), UI language core (b494456). |
| 2026-12-04 | supervisor | Owner feedback on the localhost preview: remove the áo dài; the date suit was too formal, so the suit stays without its rose and tie and a less formal date look is added (ADR-021; dusty rose chosen, sage kept as an alternative); the UI language switches between English and Vietnamese (F12, ADR-020; supersedes the English-only chrome). QA findings routed: QA-007/008/009/011/014 → 05, QA-015 and the sleep-scene layout → 02. |

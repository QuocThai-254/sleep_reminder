# Sleep Reminder — Progress

Updated by the supervisor (applied by session 01). Status values: `todo`, `doing`, `review`, `qa`, `done`, `blocked`.

## 1. Milestone gates
| Gate | Status | Closing checks |
|---|---|---|
| G0 Docs | done | Phase 0 docs committed (root 7c49bc3) and pushed |
| G1 Foundation | done | Snapshot validation of 4ffb2be and 4d40b1c: `npm ci && npm run verify && npm run e2e` green (68/68 unit, 5/5 e2e), guard negative controls shown; pushed 4d40b1c. CI on GitHub could not start (account billing lock, owner action Q6) |
| G2 Core (web) | done | All web features and the owner's feedback (outfit change, English/Vietnamese UI) merged and published; every QA finding fixed (QA-001…016); the owner reviewed the localhost preview and approved the APK export (2026-12-05) |
| G3 Integration (Android) | review | Android project merged; release 1.0.1 checked on the emulator (Android 16): install, onboarding, 359 exact alarms for 90 days, idempotent reopen, reboot restore, channel rename, Back, update over 1.0.0; open: device checklist on the owner's phone (TEST_PLAN §6: cold start ≤ 2 s, frame rate, data after a power loss, Android 7–14 force-stop, OEM battery savers) |
| G4 Release | review | Signed APK 1.0.1 (versionCode 10001, 6.78 MB, SHA-256 62700dad…46ce, built from d241891, cert a8fd7a1c…f95047fa) delivered as a local file in the owner's workbench folder with a Vietnamese install guide, and published as GitHub Release `v1.0.1` (tag on d241891, 2026-12-06; public download verified byte-identical); release key and password in the workbench `_keys` folder (ADR-023, owner backs it up). Validated statically by 06 and on the emulator by 05. Closes when the owner confirms install and notifications on the phone |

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
| T52 | QA procedure + independent validation of each integration SHA | 06 | doing | 623ee76; b51954a and b2dcac5 validated (findings QA-001..015, all fixed); E-LAY-08 deterministic, E-LAY-09 stacking guard (ac0cc46, merge fe0427c) |
| T09 | SETTINGS_CHANGED_EVENT contract + main.ts claim | 01 | done | a44d2f9, 9be70ec |
| T16 | QA fixes QA-001..005 (swipe-back, focus return, focus trap, lang=vi, bubble over sheets) | 01 | done | caa1986, 3537a6e, d00123e, fe20fe1, 282f56d |
| T17 | Tooling: E2E_PORT, no server reuse, 4 local workers, stage isolation, web icons out of the Android build | 01 | done | 20f3c3d, 4dac066, fbd5512, e4a2f6c |
| T18 | Lean cold start: first frame needs only the current painting and sprite; idle warm-up and prefetch | 02 + 03 | done | 806cf6d (merge b2dcac5), 0435897 (merge 300d79a), e6c2c43 (merge 97d64e0) |
| T53 | Owner's outfit change: no áo dài; `suit` without rose and tie; new `date-night` (ADR-021) | 02 | done | ef90080, 7db9672 (merge 97d64e0) |
| T54 | Stored-setting guards: unknown outfit id, unreadable `until`, invalid debug clock (QA-012) | 01 | done | f320bd0, ee4931e; markers removed b8fb3ea (merge 41713db) |
| T55 | UI language (F12): contract, i18n core, toolbar and sheets; main.ts wiring, toast, bubble `lang`; channel name "Lời nhắc" | 01 | done | b494456, 8ae5c84, 60e4a69 |
| T56 | Wardrobe and outfit names in both languages; QA-015 (locked cards); composited breathing (sleep-scene layout per frame) | 02 | done | f7f941d, dfc5e8e, 408cb58, 86041ad, f9aa2f8 (merge 61f41be) |
| T57 | Scene descriptions (alt texts) in both languages | 03 | done | 37659a0 (merge e24879c) |
| T58 | Settings language control; settings, onboarding and diary strings; channel text; QA-007/008/009/011/014; Gradle checksum | 05 | done | 7665b7e, cdaeb06, 6ec301e, 6dbba41, 3c09b9d, c125d9a, bfdd261, f5c0cdb (merges fd45e57, 792089f) |
| T59 | TEST_PLAN and e2e for the outfit change and the UI language | 06 | done | 729cb46, 9f1c1b0, 64a41f2, 518b6c2, 9ae48f8 (merges b956a8e, b516b05) |
| T61 | Review of every Vietnamese UI string | supervisor | done | all catalogs reviewed; changes: channel name "Lời nhắc", four wardrobe pose notes |
| T62 | Local signed release build (`npm run android:release`) | 01 | done | a5730ca |
| T63 | QA-016: sleep-scene frame rate after the composited breathing (body wrapper beside the overlays) | 02 | done | d8f7cd4 (merge c215654); accepted by 06 (docs/qa/2026-12-04-d8f7cd4.md) |
| T64 | Device checklist for the real phone: cold start, frame rate, data after a power loss | 06 | done | 4cda437 (merge 6c96322) |
| T60 | Release: version, 90-day plan, signing, APK delivery, user guide | supervisor + 01 + 05 + 06 | doing | 4042d94 (1.0.0), 44f85a7 (90 days), d241891 (1.0.1); APK delivered as a local file and as GitHub Release `v1.0.1`; waits for the owner's confirmation on the phone |
| T65 | Release validation: static (06) and emulator smoke test incl. update from 1.0.0 (05) | 05 + 06 | done | docs/qa/2026-12-05-44f85a7.md, docs/qa/2026-12-05-d241891.md (PASS); 05: 1.0.0 → 1.0.1 update keeps data and all 358 alarms, Back works with key and gesture |
| T66 | Android Back closes the open dialog or leaves the app (QA-017); onboarding "Not now" polish | 05 | done | 0dbbc6c, bc32415, bc14908 (merge 61bdbf1) |
| T67 | CI release step never replaces a published APK (ADR-024); user guide names the v1.0.1 release page | 05 | done | 8c127d0, 173774c (merge b0ee088); the step's script run against a stand-in `gh` by 05 (three cases) and 01 (five): a release with an APK under any name keeps it, a release without an APK gets an upload without `--clobber`, no release gets `create --verify-tag` |
| T68 | TEST_PLAN: AC9.3 and G4 record GitHub Release `v1.0.1`; AC9.5 and AC9.6 traced; M-UPG-01 checks the alarms after the update | 06 | done | 11f42f8 (merge 08044f7) |
| T69 | Onboarding and Settings wording: say that "báo thức chính xác" is Android's exact-alarm timer for the reminders, not a ringing alarm (the owner asked what it meant, 2026-12-06); ship with the next release | 05 | todo | — |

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
| 01 | Sleep Reminder 01 · Foundation | standing by (integration, docs scribe) |
| 02 | Sleep Reminder 02 · Character | done, standing by |
| 03 | Sleep Reminder 03 · Scenes | done, standing by |
| 04 | Sleep Reminder 04 · Schedule & content | done, standing by |
| 05 | Sleep Reminder 05 · Android & data | done, standing by (device feedback from the owner) |
| 06 | Sleep Reminder 06 · QA & release | done, standing by (device checklist with the owner) |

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
| Q4 | Approval to export the APK | Approved 2026-12-05; 1.0.1 delivered as a local file in the owner's workbench folder and as GitHub Release `v1.0.1` (2026-12-06) |
| Q5 | The repository is public; the chibi art derived from the owner's photo will be visible on GitHub | Keep public as created; the owner can switch it to private at any time (Actions stay free within the monthly quota) |
| Q6 | GitHub Actions jobs do not start: the owner's account is locked for a billing issue | Not needed: verification, APK builds and signed releases all run locally; the owner pays nothing. CI resumes by itself if the owner ever resolves it |

## 7. Risks
| Id | Risk | Mitigation |
|---|---|---|
| R1 | OEM battery savers delay or drop alarms; force-stop removes them | Exact allow-while-idle alarms, a 90-day plan refilled on every open, re-armed at the next start after a force-stop, onboarding tip, brand-by-brand battery steps in the owner's install guide |
| R2 | Usage events kept only a few days | Backfill 7 nights on each open; morning notification brings the user back daily |
| R3 | Phones without a lock screen or ROMs without keyguard events | No-lock heuristic (≥ 30 s screen-on) |
| R4 | Consistency of generated raster art across outfits and poses | Always generate from the approved concept as reference; identical framing; owner review on localhost |
| R5 | Public npm registry blocked on the dev machine | Proxy + `omit-lockfile-registry-resolved` + lockfile guard |
| R6 | Public repository | No secrets or personal data except the consented chibi art; reference photo and concept never committed (Q5) |
| R7 | Exact-alarm permission revoked by the user | Plugin deletes exact alarms; the app re-syncs on resume and warns |
| R8 | No JDK/Android SDK preinstalled | Done: portable Temurin 21 + Android SDK 36 + emulator in the workbench toolchain folder (outside the repo); `npm run android:build` |
| R9 | GitHub Actions blocked by the billing lock | Local gates; CI resumes once the owner fixes billing (Q6) |
| R10 | App-generated worktree branch names carry a work-account prefix | Merge by SHA with explicit messages; check:denylist scans commit messages and identities; supervisor pre-push gate |
| R11 | Raster art increases size | Budgets: code ≤ 150 KB gzip, each image ≤ 350 KB, all images ≤ 6 MB, APK ≤ 15 MB. Measured: code 128 KB gz, 70 images 3.80 MB (largest 316 KB), debug APK ≈ 8.1 MB |
| R12 | Cold start with the art (20–35 s on a software-GPU emulator before the lean start) | First frame needs only the current painting and sprite (2 images instead of 6–11), the rest loads on idle (T18); desktop at 4× CPU: first painting ≈ 0.6–0.9 s (E-MOT-06 budget 2.5 s); emulator timings dominated by host load; real-phone check in the device checklist |
| R13 | Quality of the Vietnamese UI copy | Typed catalogs with a build check (no missing keys, no "bạn"); every Vietnamese string reviewed by the supervisor (T61) |
| R14 | Frame rate on the shared dev machine and on the phone | Quiet-window perf run (`node tests/e2e/perf-run.ts`, trace screencast on): 58–60 fps in every scene at d8f7cd4 after QA-016; real-phone check M-APK-03 |
| R15 | WebView IndexedDB keeps losing later writes after a power loss mid-write (torn LevelDB record, seen on the emulator) | Accepted for now (ARCHITECTURE §8 known limit); device-checklist item; canary + native reset or native diary storage if it shows up on the phone |
| R16 | A `v*` tag pushed without a release would make the CI release job (once Actions and the signing secrets exist) publish its own, unvalidated build | Tags are created only by publishing a validated release with its APK (AGENTS, ADR-024); today Actions are unavailable and no signing secrets exist |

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
| 2026-12-04 | supervisor | Pushed 057fc31 (3998cae..057fc31) after the pre-push check and a snapshot gate (verify OK, e2e 133 passed, 0 failed). Merges after it: #19 painting descriptions (e24879c), language wiring (8ae5c84), channel name "Lời nhắc" (60e4a69), #20 settings picker and translated settings/onboarding/diary (792089f), #21 language specs (b956a8e), `android:release` (a5730ca), #22 locked outfit cards, composited breathing and wardrobe strings (61f41be), #23 tests (b516b05). Pushed b516b05 (057fc31..b516b05) after the same gate (verify OK, e2e 153 passed, 0 unexpected); owner preview refreshed from it. |
| 2026-12-04 | 05 | Emulator session at 84f35db: the channel rename keeps the user's channel settings and all 116 alarms; the saved language survives a force-stop; first paint needs 2 images instead of 6–11, timings dominated by host load; `-gpu host` impossible on the remote host. A crash of the emulator left a torn IndexedDB log record that kept dropping later writes (R15, accepted as a known limit). Android 7 channel fix (f5c0cdb). |
| 2026-12-04 | 06 | Every finding of the b2dcac5 verdict is fixed and guarded (QA-006…015); the suite runs as an English device; language specs E-LNG-01…09 active; E-WRD-08/09 for the outfit change and the locked cards. Allow-list for English left in Vietnamese mode approved by the supervisor. |
| 2026-12-04 | supervisor | Docs batch 5 (aa77756). Quiet-window perf run at b516b05 failed E-MOT-04 in the sleep scene (median 51.8 fps, QA-016 Major): the composited breathing scaled the box holding the sleep z's. 02 moved the breathing to a `.sr-char-body` wrapper beside the overlays (d8f7cd4); 06 accepted it independently (sleep 60 fps median, 11 of 11 runs ≥ 59.3; first painted frame ≈ 0.55–0.6 s). Merges #24 device checklist (6c96322), #25 QA-016 fix (c215654), #26 verdict (dd8db7c). Perf gates keep the Playwright trace screencast on (stricter than a phone). |
| 2026-12-05 | supervisor | Owner approved the APK export (local file in the workbench folder) and set the priority "everything free, the app keeps running". Release key created outside every git tree (`_keys`, ADR-023). Version 1.0.0 (4042d94); the plan horizon went from 30 to 90 days so months without opening the app still get reminders (ADR-022, 44f85a7; E-NTF-08 pinned in e5825e4). 1.0.0 built and validated (06 PASS; 05 emulator: 359 alarms, idempotent reopen, reboot restore, channel rename), but Back did nothing (Capacitor's App plugin swallows it without a listener): fixed by 05 (#28, 61bdbf1). 1.0.1 (d241891) built, signed and delivered with a Vietnamese install guide; pushed 1033d90, 44f85a7 and d241891 after the pre-push check and snapshot gates (verify OK, e2e 153 passed, 0 unexpected). |
| 2026-12-06 | supervisor | The owner could not move the APK from the PC to the phone (USB and cloud upload unavailable). Published GitHub Release `v1.0.1` (tag created on d241891 by the owner's account, APK as the only asset; no key, password or local path published); the public download is byte-identical (SHA-256 62700dad…46ce). The owner gets a QR code for the direct download link (outside the repo). |
| 2026-12-06 | supervisor | The owner asked for the architecture as a PDF and for how to publish a release on GitHub; both were delivered outside the repository: a PDF (Vietnamese overview with a component diagram, then the full ARCHITECTURE.md) and a Vietnamese step-by-step guide (the release web page, or `gh` with a fine-grained personal token; same key, higher version). Docs batch 8 (5ebd274). 01's review found that the CI release job would replace a published APK (`--clobber`); a published APK is now never replaced (ADR-024, #30 b0ee088). #31: the test plan traces the release page and AC9.5/AC9.6 (08044f7). Pushed 5ebd274 and 08044f7 after the pre-push check and snapshot gates (verify OK; no app code changed). |
| 2026-12-06 | supervisor | Docs batch 9 (07e0e8f, pushed after the same gates). Decision on 01's review of #30: for a `v*` tag without a release, the CI release job still creates the release with its own build; kept as is (Actions unavailable, no signing secrets), and `v*` tags are created only by publishing a validated release (AGENTS, ADR-024, R16). The architecture PDF for the owner was regenerated from the current ARCHITECTURE.md. |
| 2026-12-06 | supervisor | Docs batch 10 (9388498, pushed). The owner asked for a detailed explanation of the architecture with diagrams: delivered outside the repo as a Vietnamese PDF (27 diagrams: components, tech stack, how data is stored and read, runtime, reminders, sleep diary, build, security), checked against the code at 9388498 (module graph computed from the imports). The owner also asked what the "exact alarm" step at install means: explained, and T69 makes the in-app wording clearer in the next release. |

# Sleep Reminder — Project

Status: G2/G3 integrated on `main`, owner review on localhost in progress (2026-12-04). Owner-facing language:
Vietnamese. Repository language: English, except the character's lines and the notification texts, which are
Vietnamese content (ADR-009), and the Vietnamese UI strings of F12 (ADR-020).

## 1. Vision

A tiny, free, offline Android companion app made for one person. A chibi boy who looks 20–25 years old lives
on her phone. His outfit, pose and background follow the real time of day: sleepy in bed in the morning, at the
office, a café or cooking at home around lunch, working in the afternoon, at a night street-food stall in the
evening, chilling on his laptop at night and fast asleep after midnight. She can poke and play with him like a
"talking pet" app (without voice mimicry), dress him in ten outfits, and she receives cute Vietnamese reminders
in the Android notification bar at fixed moments of the day.

No server, no account, no background service, no cost.

## 2. Users and journeys

| Who | Description |
|---|---|
| User | One woman, Vietnamese speaker, Android phone. The app talks to her as "vợ", "bé bi" from "anh". |
| Owner | Builds and gifts the app, reviews it in the web preview during development, installs the APK on her phone. |

- **J1 Install and onboard** — the owner sideloads the APK; first launch shows a short intro, asks for the
  notification permission and checks exact alarms; the chibi appears in the scene of the current time.
- **J2 Daily reminders** — at 08:00 (good morning), 11:00 (order lunch) and twice in the afternoon a
  notification appears in the notification bar; tapping it opens the app.
- **J3 Play** — she touches the chibi (head, face, body, hands, feet) with taps, long presses, swipes or a
  shake; he reacts with an animation and a short speech bubble.
- **J4 Dress up** — she opens the wardrobe and picks one of ten outfits; at the next scene change the outfit
  follows the time again.
- **J5 Night** — in the evening, night-chill and sleep scenes any interaction shows a fixed line chosen by the owner.
- **J6 Sleep diary (hidden)** — the app records when she puts the phone down for the night (the start of the first
  phone-free stretch of ≥ 20 minutes that covers 00:20 or starts later) with the value "khò khò", one entry per
  night. The diary is reachable only from Settings.
- **J7 Owner preview** — during development the owner reviews the app on localhost (served by the supervisor from a
  reviewed snapshot), uses `?debug=1` to jump
  through the day and test notifications, and gives feedback before the APK is exported.

## 3. Daily timeline (local device time; start inclusive, end exclusive)

| Scene id | From | To | Default outfit | Pose and mood | Location (background) | Notifications | Interaction line |
|---|---|---|---|---|---|---|---|
| `sleep` | 00:20 | 08:00 | pajamas | asleep in bed under a blanket, slow breathing, floating "z" | bedroom, dark (moon, stars) | none | fixed: `zzzzzz` |
| `wake-up` | 08:00 | 08:30 | pajamas | still sleepy: yawns, rubs eyes, droopy eyelids, stretches | bedroom with the bed, morning light | 08:00 morning message | reaction lines |
| `morning` | 08:30 | 11:00 | hoodie (a different casual outfit) | awake and fresh | street-morning | none | reaction lines |
| `lunch` | 11:00 | 13:00 | casual-jacket; **chef with chef hat** when the location is kitchen | alert, standing and moving (stirring a pot in the kitchen) | daily random: office, cafe or kitchen (home) | 11:00 lunch message | reaction lines |
| `afternoon` | 13:00 | 18:00 | casual-jacket | alert, standing and moving | office or cafe (same as lunch; if lunch was kitchen, a daily random pick of office or cafe) | 2 messages at random minutes, at least 60 min apart | reaction lines |
| `evening` | 18:00 | 21:00 | casual-jacket | alert, standing and moving | night street-food stall | none | fixed: `có người thật kế bên ròi còn tìm tui chi pè` |
| `night-chill` | 21:00 | 00:20 | pajamas | awake, sitting and typing on a laptop | bedroom, night lamp | none | fixed: `Đang giờ tự chill, cần gì kím người thiệc đi, nó gảnh tui thì hong` |

Notes:
- The owner specified 21:00–24:00 for night-chill and 00:20–08:00 for sleep; the 00:00–00:20 gap extends
  night-chill (assumption A2, ADR-011).
- "casual-jacket" is a T-shirt, jeans and a jacket, as specified by the owner.

## 4. Features, priorities and acceptance criteria

Priorities: **Must**, **Should**, **Could** (MoSCoW).

### F1 Scene engine — Must
- AC1.1 `resolveScene(now, seed)` returns the scene of §3 for every minute of the day. Unit tests cover every
  boundary minute: 00:00, 00:19, 00:20, 07:59, 08:00, 08:29, 08:30, 10:59, 11:00, 12:59, 13:00, 17:59, 18:00,
  20:59, 21:00, 23:59.
- AC1.2 While the app is open the scene changes within 5 s of a boundary without a reload (timer to the next
  boundary plus a re-check on visibility change, resume and clock or time-zone change).
- AC1.3 The lunch location is chosen per local date from {office, cafe, kitchen} with a seeded RNG: the same
  install and date always give the same location; the afternoon location is the lunch location when it is office
  or cafe, otherwise a seeded pick of office or cafe.
- AC1.4 Kitchen means outfit `chef` with the chef hat and a cooking idle.
- AC1.5 Real-time details: each scene shows a clock with the current time, and the window or sky lighting
  matches the scene.

### F2 Notifications in the notification bar — Must
- AC2.1 Every day: one morning message at 08:00, one lunch message at 11:00, two afternoon messages at random
  minutes in [13:00, 18:00) that are at least 60 minutes apart and have different texts. No other notifications;
  nothing between 18:00 and 08:00.
- AC2.2 Each category has exactly 50 Vietnamese messages. The owner's sentence is message #1 of its pool, verbatim:
  - morning: `Chào vợ iu buổi sáng, dậy thui nè, anh hun cái hehe`
  - lunch: `Bé bi cưng iu của anh ơi đặt đồ ăn nè`
  - afternoon: `Vợ bi xinh iu nhớ lâu lâu nghỉ tay xíu nha, anh nhớ vợ lausmmm iu em nhứt chên đời`
- AC2.3 Selection is a no-repeat cycle: within any cycle of 50 draws of a category no text repeats. The plan is
  deterministic from (install seed, date), so the web preview and the Android app produce identical plans.
- AC2.4 Android uses local scheduled notifications (exact, allow-while-idle alarms): no server, no background
  service. The app keeps a rolling 90-day plan (at most 360 exact alarms; Android allows 500 per app) that is
  re-synced idempotently on every start and resume and restored after a reboot, so reminders keep coming for
  three months even if the app is never opened; any open (including a tap on a reminder) extends it again (owner
  priority 2026-12-05: the app keeps running without maintenance).
- AC2.5 A notification shows the app icon, a title and the full text (big-text style); tapping it opens the app.
- AC2.6 Permissions: POST_NOTIFICATIONS on Android 13+; exact alarms via USE_EXACT_ALARM (sideloaded app) with a
  graceful fallback to inexact alarms and a visible warning if exact alarms are unavailable.
- AC2.7 Web preview: the debug panel lists the plan; when a planned time passes while the page is open, an in-app
  toast appears and, if permitted, a browser notification.
- AC2.8 Settings has an on/off switch per category.

### F3 Chibi character — Must
- AC3.1 Male chibi who looks 20–25, about 2.5 heads tall, drawn as high-quality RASTER illustrations (WebP sprites
  per pose and outfit, generated from the owner-approved concept sheet) and animated in code (ADR-017). The look
  follows the owner's reference photo (received 2026-12-04) and the approved concept: dark brown-black hair with
  soft middle-parted curtain bangs and fluffy volume on top, browline glasses (black top rim, thin silver lower rim),
  warm light-tan skin, straight dark brows, calm gentle smile. The photo and the concept sheet are kept outside the
  repository and are never committed or published.
- AC3.2 Poses: `stand` (breathing, blinking, small sway, looking around), `sleepy` (yawn, rub eyes, droopy
  eyelids, stretch), `cook` (stirring), `sit-laptop` (typing loop), `lie-sleep` (in bed under a blanket, slow
  breathing, floating "z").
- AC3.3 Idle animation keeps ≥ 55 fps with 4× CPU throttling on a 390×844 viewport and pauses while the page is hidden.
- AC3.4 Honours `prefers-reduced-motion` (smaller amplitudes, no large looping motion).

### F4 Touch interactions — Must
- AC4.1 Hit zones: head, face, body, left hand, right hand, feet. Gestures: tap, double-tap, triple-tap,
  long-press (≥ 600 ms), swipe left/right/up/down, device shake where supported.
- AC4.2 At least 12 distinct reactions (for example happy squint on a head pat, blush on a cheek poke, puffed
  cheeks, giggle on a belly poke, hop on a foot tap, hug with hearts on a long press, spin then dizzy on a swipe,
  laugh on a triple tap, wave on a double tap, high-five on a hand tap, dizzy stars on a shake, surprised jump).
  Each lasts ≤ 2.5 s, can be interrupted, and shows a short Vietnamese line from a pool of at least 3 lines per reaction.
- AC4.3 Scene overrides, verbatim: `evening` → `có người thật kế bên ròi còn tìm tui chi pè`;
  `night-chill` → `Đang giờ tự chill, cần gì kím người thiệc đi, nó gảnh tui thì hong`;
  `sleep` → `zzzzzz` and he stays asleep (may turn over or mumble).
- AC4.4 Works with touch, mouse and pen; no accidental zoom, scroll or text selection; a light haptic tick where supported.

### F5 Wardrobe — Must
- AC5.1 Ten outfits styled for a man aged 20–25, each correct in every pose:
  `pajamas`, `casual-jacket` (white T-shirt, grey-sage zip-up harrington jacket with a darker green-grey collar,
  blue jeans, white sneakers — the outfit of the owner's reference photo), `chef` (chef coat, apron, chef hat), `hoodie`
  (hoodie, joggers, sneakers), `office` (shirt, tie, slacks), `sporty` (tee, shorts, headband, running shoes),
  `streetwear` (oversized tee, cargo pants, cap), `beach` (Hawaiian shirt, shorts, sunglasses), `date-night`
  (smart-casual: dusty-rose knit polo, light chinos, brown belt, watch, white sneakers; no blazer, tie or props) and
  `suit` (navy suit, white shirt with an open collar, pocket square; no tie, nothing in the hands). Owner feedback
  2026-12-04: the áo dài was removed, the former date suit lost its rose and tie and became `suit`, and `date-night`
  was added as the less formal date look (ADR-021).
- AC5.2 A wardrobe sheet shows ten thumbnails plus "Auto (follow time)". A chosen outfit is shown in the `stand`
  pose until the next scene boundary, then Auto resumes; special poses (`sleepy`, `cook`, `sit-laptop`,
  `lie-sleep`) keep their own outfit and the sheet says so (ADR-018). The choice survives a reload until then.

### F6 Live backgrounds — Must
- AC6.1 Locations: bedroom (morning, night-lamp and dark lighting of the same room), street-morning, office, cafe,
  kitchen, night-food-street. Raster illustrations in the concept's style (ADR-017) with code-driven ambient overlays
  (sunbeams and dust, a passing bicycle, monitor glow, coffee steam, pot steam, lantern flicker and passing motorbike
  lights, moon and twinkling stars).
- AC6.2 Scene changes cross-fade in ≤ 800 ms.
- AC6.3 Fills portrait phones (320–480 px wide, 9:16 to 9:21) edge to edge with no bars; letterboxes to a 9:16
  column only on wider screens (tablets, desktop); safe-area aware.

### F7 Hidden sleep diary ("khò khò") — Must (privacy rules in §6)
- AC7.1 For each night (evening date N) at most one entry `{date and time, "khò khò"}` is stored: the start of the
  first **phone-free stretch** (no unlock) lasting at least **20 minutes** that is still going on at 00:20 or starts
  after 00:20 and before 08:00. A stretch starts when the screen goes off after real use or the phone is powered
  off. If she was already asleep before 00:20, the real start of that stretch is logged (owner decision 2026-12-04),
  but never one that began before 18:00 of day N. If no such stretch exists, nothing is stored.
- AC7.2 Screen wake-ups caused by notifications (screen on without an unlock) never count as use.
- AC7.3 No background service and no persistent notification: detection is retroactive from Android usage events
  when the app is opened (backfills up to 7 nights), plus a foreground fallback when the app itself is open at the
  moment the screen turns off. Analysis in ARCHITECTURE §7.
- AC7.4 Stored only on the device (IndexedDB); never sent anywhere.
- AC7.5 No visible entry on the main screen; reachable from Settings → "Sleep diary" (list of date, time and
  "khò khò"; clear all).
- AC7.6 The detection is a pure TypeScript function with unit tests for: already asleep before 00:20 (start time
  logged), a short break before 00:20 followed by use past 00:20, a session spanning 00:20, a stretch shorter than
  20 minutes, notification wake-ups, a phone without a lock screen, power-off, several sessions, a night without use,
  a phone untouched since the afternoon (nothing logged), use all night until 08:00 (nothing logged).

### F8 Web preview and debug tools — Must during development
- AC8.1 The web build is reviewed locally only (owner decision 2026-12-04): `npm run dev` →
  http://127.0.0.1:5173/?debug=1, or `npm run build && npm run preview` → http://127.0.0.1:4173/. Nothing is
  published as a website.
- AC8.2 `?debug=1` shows a debug panel: time travel (set date and time, jump to each scene, speed ×1/×60/×600),
  trigger a notification of any category, view the 90-day plan, inject synthetic screen events for the sleep
  diary, reset local data. The panel is excluded from the Android build.

### F9 Android app — Must (export gated by the owner's approval)
- AC9.1 Capacitor Android project; app name "Sleep Reminder"; package id `io.github.quocthai254.sleepreminder`;
  icon and splash made from the chibi.
- AC9.2 APK ≤ 15 MB; cold start ≤ 2 s on a mid-range phone; fully offline.
- AC9.3 GitHub Actions builds a debug APK artifact on every push to `main`; a signed release APK is attached to a
  GitHub Release when the owner approves (tag `v*`).
- AC9.4 Permissions limited to POST_NOTIFICATIONS, USE_EXACT_ALARM (or SCHEDULE_EXACT_ALARM), RECEIVE_BOOT_COMPLETED,
  WAKE_LOCK (plugin), VIBRATE (haptics, ADR-019) and PACKAGE_USAGE_STATS (sleep diary, granted by the user in system
  settings). No INTERNET permission (ADR-006, verified), no location, no contacts.
- AC9.5 The Android Back button and the back gesture close the topmost open sheet or dialog (the sleep diary goes
  back to Settings; the first-run flow is skipped as with Escape); with nothing open they leave the app, which keeps
  running (QA-017, fixed in 1.0.1).
- AC9.6 A newer release installs over the previous one as an update (same package and signing key, higher
  versionCode) and keeps settings, the sleep diary and the scheduled reminders (verified 1.0.0 → 1.0.1).

### F10 Onboarding and settings — Should
- AC10.1 First launch: short intro, notification permission, exact-alarm check, battery-optimisation tip.
- AC10.2 Settings: notification switch per category, "send a test notification", sleep diary (usage-access
  status, button to open the system setting, diary viewer), reset outfit, language (F12), about and version.

### F11 Action bar — Could
- AC11.1 Three quick actions (heart → hug, milk tea → happy sip, pillow → pillow toss) with animations that fit the
  scene (in `sleep` only a soft pillow pat).

### F12 UI language (English / Tiếng Việt) — Must (owner request 2026-12-04, ADR-020)
- AC12.1 Settings has a "Language · Ngôn ngữ" control with "English" and "Tiếng Việt". A switch updates every
  visible piece of chrome at once, without a reload, and is saved on the device.
- AC12.2 With no saved choice the app follows the device: Vietnamese when the device's preferred languages list
  Vietnamese before English, otherwise English. `<html lang>` follows the active language.
- AC12.3 Translated: every user-visible chrome string, including aria-labels, titles and alt texts: toolbar,
  sheets, wardrobe and outfit names, settings, onboarding, diary, toasts, scene descriptions, and the Android
  notification channel name and description.
- AC12.4 Not translated: the character's lines and the notification titles and texts (always the owner's
  Vietnamese content, marked `lang="vi"` when the chrome is English), the app name "Sleep Reminder", and the debug
  panel (a developer tool, English).
- AC12.5 A build fails when a string is missing or empty in either language or its placeholders differ; the
  Vietnamese chrome avoids second-person pronouns and calls the character "anh ấy".

## 5. Non-goals
Voice recording or mimicry; iOS; Play Store publishing; accounts; any backend or cloud sync; analytics; ads;
in-app purchases; more than one user; UI languages other than English and Vietnamese.

## 6. Limits, content, IP and privacy
- **Cost and hosting:** free and permanent only — GitHub Actions (CI and APK builds) and GitHub Releases (APK),
  free for this public repository; the web preview runs on localhost only (owner decision 2026-12-04). No paid
  service, no server. Nothing the app needs expires: no account, subscription or online service; the release
  signing certificate is valid until 2054; reminders are scheduled locally (AC2.4). The APK can also be built
  locally (`npm run android:release`), so even the GitHub Actions billing lock (Q6) does not block a release.
- **Weight:** code (HTML, JS, CSS, fonts) ≤ 150 KB gzipped; each image ≤ 350 KB, all images ≤ 6 MB (only the
  current background and sprite load first); APK ≤ 15 MB.
- **Content and IP:** original character, art and text only. Talking-pet apps are a reference for the interaction
  style only; no third-party character names, art, sounds or UI. Third-party fonts or art only with a permissive
  licence (OFL, MIT, CC0) recorded in `ATTRIBUTIONS.md`.
- **Reference photo:** used by the character designer as visual input only; never committed, never published.
- **Privacy:** all data stays on the device (IndexedDB): settings, outfit override, sleep diary. No network
  requests, no analytics. The sleep diary requires the user to grant "Usage access"; it reads only screen, lock and
  power events (no app names, no content) and keeps one timestamp per night; the user can view and clear it.
  Nothing personal is published: the reference photo stays outside the repository; the chibi art derived from it
  is public with the repository (Q5).

## 7. Roadmap and milestone gates
| Gate | Content | Closed when |
|---|---|---|
| G0 Docs | PROJECT, ARCHITECTURE, PROGRESS, AGENTS, handoff | committed and pushed |
| G1 Foundation | scaffold, contracts, stubs, CI, denylist and lockfile guards | CI green on `main`, the local preview serves the shell |
| G2 Core (web) | scene engine, content, planner, character, wardrobe, interactions, backgrounds, debug panel | QA verdict PASS on the merged SHA, owner reviews it on localhost |
| G3 Integration (Android) | Capacitor project, notifications, storage and migrations, sleep diary, onboarding, settings, APK artifact | QA verdict PASS, CI builds the debug APK |
| G4 Release | owner approval, signed APK on GitHub Releases, user guide | owner confirms install and notifications on the phone |

## 8. Assumptions (reversible; owner may override)
- A1 All times are the phone's local time (Asia/Ho_Chi_Minh expected).
- A2 00:00–00:20 extends night-chill.
- A3 The two afternoon notifications use two different messages.
- A4 "Random one per day" is a no-repeat cycle over the 50 messages of each category.
- A5 Lunch location is uniform over office, cafe, kitchen; afternoon follows §3.
- A6 Morning 08:30–11:00 uses the hoodie outfit and the street-morning background.
- A7 "Turning the phone off" means the screen goes off after real use (power button or timeout) or the phone is
  powered off; the diary logs the start of the first phone-free stretch of ≥ 20 minutes that covers 00:20 or starts
  between 00:20 and 08:00 (owner decision 2026-12-04: sleeping before 00:20 also counts; 20-minute quiet period).
- A8 UI chrome is mostly icons, in English or Vietnamese (F12; superseded the English-only chrome on 2026-12-04);
  the character's voice and the notification texts are always Vietnamese.
- A9 The chibi follows the owner's reference photo (received 2026-12-04); a concept sheet (v1) was shared with the
  owner for feedback; both stay outside the repository.
- A10 The APK is sideloaded, not published on the Play Store.

## 9. Open questions for the owner
- Q1 ~~Reference photo for the chibi~~ — received 2026-12-04; concept v1 approved; outfit feedback applied
  2026-12-04 (AC5.1).
- Q2 Sleep diary privacy: the default is local-only, opt-in "Usage access", viewer in Settings. Confirm.
- Q3 Morning 08:30–11:00 look (A6) — change if you prefer another outfit or background.
- Q4 ~~Approval to export the APK after reviewing the web preview on localhost (G4)~~ — approved 2026-12-05; the
  signed APK is delivered as a local file in the owner's workbench folder and, since 2026-12-06 (the owner could
  not copy files from the PC to the phone), as GitHub Release `v1.0.1` on this public repository.
- Q5 The repository is public, so the chibi art derived from the owner's photo will be visible on GitHub; keep it
  public (default) or switch the repository to private.
- Q6 GitHub Actions does not start jobs because the owner's GitHub account is locked for a billing issue. Not
  needed: verification, APK builds and signed releases run locally, so the owner pays nothing.

## 10. Glossary
- **Scene** — one row of §3 (time range, outfit, pose, location, line).
- **Location** — the background place; **lighting** — its time-of-day variant.
- **Pose** — the character's body arrangement; **reaction** — a short animation triggered by an interaction.
- **Zone / gesture** — where and how the user touched the character.
- **Plan** — the list of notifications for the next 90 days; **slot** — 1 morning, 2 lunch, 3–4 afternoon.
- **Day key** — local date `YYYY-MM-DD`; **night key** — the date of the evening a night belongs to.
- **Unlocked session** — the time between an unlock and the next screen-off or shutdown.
- **Quiet period / phone-free stretch** — time without a new unlocked session after a screen-off; it counts as sleep
  from 20 minutes on.
- **Usage access** — Android special permission that lets the app read usage events.
- **Exact alarm** — Android alarm that fires at the exact minute, even in Doze.
- **Web preview** — the local build served on 127.0.0.1; **debug panel** — its `?debug=1` tools.

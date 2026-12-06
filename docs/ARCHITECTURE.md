# Sleep Reminder — Architecture

Keep this document current after every change. Each decision gets an ADR in §14.
The TypeScript files in `src/contracts/` are the source of truth for the contracts mirrored in §5.

## 1. Principles
1. **Web first, one codebase.** The app is a small TypeScript web app. The same build runs in the browser (local
   preview on 127.0.0.1) and inside an Android WebView (Capacitor).
2. **Nothing runs in the background.** Notifications are scheduled with the OS alarm service; the sleep diary is
   computed after the fact from Android's own usage log. No foreground service, no polling, no server.
3. **Deterministic days.** Every daily random choice comes from a seeded RNG of (install seed, date), so the preview,
   the app and the tests agree without storing a schedule.
4. **Local only.** All data lives on the device. The app makes no network requests.
5. **Small.** Vanilla TypeScript, no UI framework, compressed WebP art loaded lazily. Code ≤ 150 KB gzipped, all
   images ≤ 6 MB, APK ≤ 15 MB.

## 2. Tech stack
| Concern | Choice | Why |
|---|---|---|
| Language | TypeScript 6.0.x (`strict`) | Types for the contracts; 7.x only once typescript-eslint supports it (ADR-013) |
| Build | Vite 8.4.x, `base: './'` | Fast dev server, tiny static output usable by the local preview server and in Capacitor |
| UI | Vanilla TS + DOM + CSS / Web Animations API; raster WebP art (character sprites, backgrounds) with SVG/CSS overlays; Nunito font (OFL, latin + vietnamese) | Small bundle; art quality matching the owner-approved concept (ADR-017) |
| Storage | IndexedDB via `idb` 8.0.x (ISC) | Real database in both the browser and the WebView, ~1 KB wrapper (ADR-006) |
| Android shell | Capacitor 8.6.x (`@capacitor/core`, `cli`, `android`), `@capacitor/app` 8.1.x | MIT, mature WebView wrapper, plugin model for native code (ADR-001) |
| Notifications | `@capacitor/local-notifications` 8.3.x (exact, allow-while-idle alarms) | Local scheduling without a server or background service (ADR-002) |
| Native code | One local Capacitor plugin `ScreenEvents` (Java) inside `android/` | Reads usage events and screen-off-while-open marks for the sleep diary (ADR-005) |
| Unit tests | Vitest 5.1.x + jsdom + fake-indexeddb | Fast, TS-native; IndexedDB migrations testable |
| E2E tests | Playwright 1.65.x (Edge locally, Chromium in CI) | Real touch/pointer events on a phone viewport |
| Lint/format | ESLint 10 + typescript-eslint 8 + Prettier 3 | Includes the "no direct Date" rule (AGENTS §4) |
| CI/CD | GitHub Actions; GitHub Releases; web review on localhost only | Free for a public repository; no public web hosting (ADR-007) |

Versions are pinned exactly in `package.json`. Node 24+ (CI uses Node 24 LTS).

## 3. Repository layout and module boundaries
```
AGENTS.md                      rules for agents
docs/                          PROJECT, ARCHITECTURE, PROGRESS, TEST_PLAN, USER_GUIDE, handoff/
index.html                     app host page with CSP
public/                        static files (web manifest, sw.js for preview notifications, icons)
src/main.ts                    composition root and the 1-second tick loop (01)
src/contracts/                 shared types, ids and entry-point signatures (01; changes need supervisor approval)
src/app/                       helpers for main.ts: URL params, language, stage hooks, settings events, setting guards (01)
src/i18n/                      UI language core: active locale, device default, defineStrings, followLocale (01)
src/<area>/strings.ts          each area's chrome strings in English and Vietnamese (owned by the area)
src/ui/shell|bubble|toast/     layout, speech bubble, toast (01)
src/core/                      pure logic: clock, rng, schedule, daily choices, planner, interactions (04)
src/core/sleep/                sleep-onset detection, pure (05)
src/content/                   Vietnamese messages and lines (04)
src/ui/debug/                  debug panel, web preview only (04)
src/character/                 chibi sprite controller, overlays, reactions, hit zones (02)
src/assets/character/          character WebP sprites + sprites.json metadata (02)
src/ui/wardrobe/               wardrobe sheet (02)
src/scenes/                    backgrounds, lighting, ambient overlays, transitions, character placement (03)
src/assets/scenes/             background WebP files + scenes.json metadata (03)
src/platform/                  web and android adapters: storage, notifier, screen events, haptics (05)
src/ui/settings|onboarding|diary/  settings, first-run flow, sleep diary viewer (05)
android/                       Capacitor Android project + ScreenEvents plugin (05)
tests/e2e/                     Playwright specs (06)
scripts/                       guards and helpers: denylist, lockfile, size (01)
.github/workflows/             ci.yml (01); android.yml (05)
```
Rules: an area imports other areas only through `src/<area>/index.ts` or `src/contracts/`. `src/core/**` and
`src/content/**` are pure (no DOM, no platform) and run in Node tests. Session 01 creates a working stub behind
every entry point so `main.ts` never needs to change when an area replaces its stub.

## 4. Runtime composition (`src/main.ts`)
1. `platform = await createPlatform()` (web or android). Read `installSeed`, create it on first run
   (16 random bytes, hex) and store it.
2. `clock = createClock()`; in the web preview with `?debug=1` the clock restores `debugClock` (offset, speed).
   Stored values are validated when read: an `outfitOverride` with an unknown outfit id or an unparseable `until`,
   and a `debugClock` whose offset is not a finite number, count as none and are cleared (`src/app/outfit-override.ts`,
   `src/app/debug-clock.ts`); a saved `language` this version does not know follows the device and stays saved.
3. **Language** (`startLanguage`, `src/app/language.ts`, after the clock and before the views):
   `setLocale(resolveLocale(saved language))` (device default: the first of `navigator.languages` that is `en` or `vi`,
   else English; a device `languagechange` re-applies it while nothing is saved); `<html lang>` follows;
   `notifier.setChannelText?(…)` gets the channel name and description in the active language at start and after
   every change.
4. `shell = createShell(#app)`, `sceneView = createSceneView(shell.stage)`,
   `character = createCharacter(sceneView.characterSlot)`, `bubble`, `toast`.
5. **Tick** every 1 s while the page is visible, and immediately on clock jumps, `visibilitychange` and app resume:
   `state = resolveScene(clock.now(), seed)`; if the scene, location, lighting or pose changed →
   `sceneView.show(state)`, `character.setPose(state.pose)`; outfit = valid override (`until` > now) or
   `state.defaultOutfit` → `character.setOutfit(outfit)`. The web notifier also checks due items on each tick.
6. **Interaction**: `character.onInteract(e)` → `decideInteraction(state, e, rng)` → `character.play(reaction)`,
   `bubble.say(line)`, `platform.haptics()`.
7. **Wardrobe**: picking an outfit stores `outfitOverride = { outfit, until: state.end }`; "Auto" stores `null`.
8. **Notifications**: on start and on resume (at most every 10 min) `plan = buildPlan(now, PLAN_DAYS, seed, prefs)`
   → `platform.notifier.sync(plan)`.
9. **Sleep diary**: on start and on resume `runSleepDiary({ platform, clock })` (Android; no-op on web unless
   synthetic events were injected through the debug panel).
10. **Onboarding** when `onboardingDone` is not set (Android): a focus-trapped dialog (Tab/Shift+Tab stay inside, the
   primary button keeps the focus on every step and is `aria-disabled` while busy; "Not now" shows only while the
   notification permission can still be asked); Escape (and Android Back) closes it like a sheet,
   skips the rest of the tour, requests nothing (notifications can be allowed later in Settings) and returns the
   focus. **Debug panel** only on web with `?debug=1`.
11. Pause all animation (`setPaused(true)`) while the page is hidden.

## 5. Contracts (mirror of `src/contracts/`)
```ts
// time.ts
export type DayKey = string; // 'YYYY-MM-DD', local date
export interface Clock {
  now(): Date;                              // real or time-travelled instant
  onJump(cb: () => void): () => void;       // time travel or speed change; returns unsubscribe
}

// scene.ts
export const SCENE_IDS = ['sleep', 'wake-up', 'morning', 'lunch', 'afternoon', 'evening', 'night-chill'] as const;
export const LOCATION_IDS = ['bedroom', 'street-morning', 'office', 'cafe', 'kitchen', 'night-food-street'] as const;
export const LIGHTING_IDS = ['dark', 'morning', 'day', 'night', 'night-lamp'] as const;
export const POSE_IDS = ['stand', 'sleepy', 'cook', 'sit-laptop', 'lie-sleep'] as const;
export interface SceneState {
  scene: SceneId; location: LocationId; lighting: LightingId; pose: PoseId;
  defaultOutfit: OutfitId;
  fixedLine: string | null;   // verbatim line replacing reaction lines (evening, night-chill, sleep)
  start: Date; end: Date;     // bounds of this occurrence, start inclusive, end exclusive
  dayKey: DayKey;             // local date of `now`, used for daily random choices
}

// outfit.ts
export const OUTFIT_IDS = ['pajamas', 'casual-jacket', 'chef', 'hoodie', 'office', 'sporty',
  'streetwear', 'date-night', 'beach', 'suit'] as const;   // ao-dai removed, date-suit → suit (ADR-021)
export interface OutfitMeta { id: OutfitId; label: string }           // English label
export interface OutfitOverride { outfit: OutfitId; until: string }   // ISO instant (scene end)

// i18n.ts (ADR-020)
export const LOCALES = ['en', 'vi'] as const;
export const DEFAULT_LOCALE: Locale = 'en';
export const LANGUAGE_SETTING = 'language';   // SettingValues.language: Locale | null (null = follow the device)
export interface StringCatalogs<E extends StringCatalog> { en: E; vi: { [K in keyof E]: string } }
export interface Translate<E> { (key, ...values): string; catalogs: StringCatalogs<E> }   // `{name}` placeholders typed

// interaction.ts
export const ZONE_IDS = ['head', 'face', 'body', 'hand-left', 'hand-right', 'feet'] as const;
export const GESTURE_IDS = ['tap', 'double-tap', 'triple-tap', 'long-press', 'swipe-left',
  'swipe-right', 'swipe-up', 'swipe-down', 'shake'] as const;
export const REACTION_IDS = ['happy-squint', 'blush', 'puff-cheeks', 'giggle', 'hop', 'hug',
  'spin-dizzy', 'laugh', 'wave', 'high-five', 'dizzy-stars', 'surprised', 'yawn', 'stretch',
  'turn-over', 'sleep-mumble', 'type-faster', 'stir-pot', 'sip-tea', 'pillow-toss'] as const;
export interface InteractionEvent { zone: ZoneId | null; gesture: GestureId }
export interface InteractionDecision { reaction: ReactionId; line: string | null }

// notifications.ts
export const NOTIFICATION_CATEGORIES = ['morning', 'lunch', 'afternoon'] as const;
export type NotificationSlot = 1 | 2 | 3 | 4;   // 1 morning 08:00, 2 lunch 11:00, 3 and 4 afternoon
export const PLAN_DAYS = 90;   // ≤ 360 alarms (Android: 500 per app); refilled on every start/resume (ADR-022)
export interface PlannedNotification {
  id: number;            // Number(dayKey without '-') * 10 + slot, e.g. 2026-12-04 slot 3 → 202612043
  category: NotificationCategory; slot: NotificationSlot; dayKey: DayKey;
  at: Date;              // local fire time
  title: string; body: string;
}
export type NotificationPrefs = Record<NotificationCategory, boolean>;

// sleep.ts
export const SCREEN_EVENT_TYPES = ['screen-on', 'screen-off', 'unlock', 'lock', 'shutdown', 'startup'] as const;
export interface ScreenEvent { type: ScreenEventType; at: number }   // epoch ms
export interface SleepDetectConfig {
  earliest: string;                         // 'HH:MM' on the evening date, default '18:00'
  anchor: string;                           // 'HH:MM' after midnight, default '00:20'
  end: string;                              // 'HH:MM' after midnight, default '08:00'
  quietMinutes: number;                     // default 20 (owner decision 2026-12-04)
  noKeyguardMinSessionSeconds: number;      // default 30
}
export const SLEEP_VALUE = 'khò khò';
export interface SleepLogEntry {
  night: DayKey;          // date of the evening the night belongs to (window 2026-12-04 00:20 → '2026-12-03')
  at: string;             // ISO 8601 local time with offset, e.g. '2026-12-04T01:12:00+07:00'
  value: typeof SLEEP_VALUE;
  source: 'usage-events' | 'foreground';
  createdAt: string;      // ISO 8601
}

// storage.ts
export interface SettingValues {
  installSeed: string; notificationPrefs: NotificationPrefs; outfitOverride: OutfitOverride | null;
  onboardingDone: boolean; planSyncedAt: string; debugClock: { offsetMs: number; speed: number } | null;
  language: Locale | null;
}
export type SettingKey = keyof SettingValues;
export interface StoragePort {
  getSetting<K extends SettingKey>(key: K): Promise<SettingValues[K] | undefined>;
  setSetting<K extends SettingKey>(key: K, value: SettingValues[K]): Promise<void>;
  addSleepEntryIfAbsent(entry: SleepLogEntry): Promise<boolean>;   // false when the night exists
  listSleepEntries(): Promise<SleepLogEntry[]>;                      // newest first
  clearSleepEntries(): Promise<void>;
  addSleepCandidate(c: { night: DayKey; at: number }): Promise<void>;
  takeSleepCandidates(): Promise<{ night: DayKey; at: number }[]>;  // returns and removes
  clearAll(): Promise<void>;                                         // debug reset
}

// platform.ts
export type PermissionState = 'granted' | 'denied' | 'prompt';
export interface NotifierPort {
  readonly kind: 'web' | 'android';
  permission(): Promise<PermissionState>;
  requestPermission(): Promise<PermissionState>;
  exactAlarms(): Promise<'granted' | 'denied' | 'not-needed'>;
  sync(plan: readonly PlannedNotification[]): Promise<{ scheduled: number; cancelled: number }>; // idempotent
  showNow(n: { title: string; body: string; category: NotificationCategory }): Promise<void>;
  checkDue?(now: Date): void;    // web only: fire due items as toast + browser notification
  setChannelText?(text: { name: string; description: string }): Promise<void>;   // Android only: channel in the UI language
}
export interface ScreenEventsPort {
  status(): Promise<{ supported: boolean; granted: boolean }>;
  openSettings(): Promise<void>;
  query(fromMs: number, toMs: number): Promise<ScreenEvent[]>;
  consumeForegroundScreenOffs(): Promise<number[]>;
  inject?(events: readonly ScreenEvent[]): void;   // web preview/debug only (fake source)
  clear?(): void;                                   // web preview/debug only
}
export interface Platform {
  kind: 'web' | 'android';
  storage: StoragePort; notifier: NotifierPort; screenEvents: ScreenEventsPort;
  haptics(): void;
}
```

Area entry points (`src/<area>/index.ts`):
```ts
// character (02)
export interface Appearance { skin: string; hairColor: string; hairStyle: string; eyeColor: string; glasses: boolean }
export interface CharacterController {
  readonly element: SVGSVGElement;
  setPose(pose: PoseId): void; setOutfit(outfit: OutfitId): void;
  play(reaction: ReactionId): Promise<void>;                  // resolves when finished or interrupted
  onInteract(cb: (e: InteractionEvent) => void): () => void;  // gesture + zone recognition lives here
  setPaused(paused: boolean): void; destroy(): void;
}
export function createCharacter(host: HTMLElement, opts: { reducedMotion: boolean; appearance?: Partial<Appearance> }): CharacterController;
export const OUTFITS: readonly OutfitMeta[];                 // display order, English labels (contract)
export function outfitLabel(outfit: OutfitId): string;       // label in the active UI language
export function createOutfitThumbnail(outfit: OutfitId): SVGSVGElement;
// ui/wardrobe (02)
export function createWardrobe(host: HTMLElement, opts: { current(): OutfitId | 'auto'; onPick(c: OutfitId | 'auto'): void }): { open(): void; close(): void; destroy(): void };
// scenes (03)
export interface SceneView { readonly characterSlot: HTMLElement; show(state: SceneState): void; setPaused(p: boolean): void; destroy(): void }
export function createSceneView(host: HTMLElement, opts: { clock: Clock; reducedMotion: boolean }): SceneView;
// core (04)
export function createClock(): Clock & { travel(to: Date): void; setSpeed(speed: number): void; reset(): void; state(): { offsetMs: number; speed: number } };
export function dayKeyOf(d: Date): DayKey;
export function rngFor(...parts: string[]): () => number;
export function resolveScene(now: Date, seed: string): SceneState;
export function buildPlan(from: Date, days: number, seed: string, prefs: NotificationPrefs): PlannedNotification[];
export function decideInteraction(state: SceneState, e: InteractionEvent, rand: () => number): InteractionDecision;
// content (04)
export const MESSAGES: Record<NotificationCategory, readonly string[]>;   // exactly 50 each
export const NOTIFICATION_TITLES: Record<NotificationCategory, string>;
export const REACTION_LINES: Record<ReactionId, readonly string[]>;
export const FIXED_LINES: { evening: string; nightChill: string; sleep: string };
// ui/debug (04)
export function mountDebugPanel(host: HTMLElement, deps: { clock: ReturnType<typeof createClock>; platform: Platform; seed: string }): () => void;
// core/sleep (05)
export function nightWindow(night: DayKey, cfg?: Partial<SleepDetectConfig>): { earliest: number; anchor: number; end: number };
export function detectSleepOnset(events: readonly ScreenEvent[], night: DayKey, nowMs: number, cfg?: Partial<SleepDetectConfig>): number | null;
// platform (05)
export function createPlatform(): Promise<Platform>;
export function runSleepDiary(deps: { platform: Platform; clock: Clock }): Promise<{ added: number }>;
// ui/settings, ui/onboarding, ui/diary (05)
export function mountSettings(host: HTMLElement, deps: { platform: Platform; clock: Clock }): { open(): void; destroy(): void };
export function runOnboarding(host: HTMLElement, deps: { platform: Platform }): Promise<void>;
// ui/shell, ui/bubble, ui/toast (01)
export function createShell(root: HTMLElement): { stage: HTMLElement; overlay: HTMLElement; toolbar: HTMLElement };
export function createBubble(host: HTMLElement): { say(text: string, ms?: number): void; clear(): void };
export function createToast(host: HTMLElement): { show(title: string, body: string): void };
// i18n (01)
export function getLocale(): Locale; export function setLocale(locale: Locale): void;
export function followLocale(render: (locale: Locale) => void): () => void;   // runs now and after each change
export function deviceLocale(preferred?: readonly string[]): Locale;
export function resolveLocale(saved: unknown, device?: Locale): Locale;
export function isLocale(value: unknown): value is Locale;
export function defineStrings<E>(catalogs: StringCatalogs<E>): Translate<E>;   // only in src/<area>/strings.ts
```

### 5.1 Cross-area conventions
- **In-page notifications (web):** the web notifier (due items and `showNow`) dispatches
  `window.dispatchEvent(new CustomEvent('sr:notify', { detail: { title, body, category } }))`; `main.ts` listens
  and shows the toast. Areas never import the toast directly.
- **Settings changes:** an area that changes a setting held in memory by `main.ts` dispatches the cancelable
  `SETTINGS_CHANGED_EVENT` (`'sr:settings-changed'`, `detail: { key: SettingKey }`); `main.ts` claims it with
  `preventDefault()` and re-reads `outfitOverride` (then ticks), re-syncs the plan for `notificationPrefs`, or
  applies `language` (`setLocale`, `<html lang>`, channel text). If nobody claims it, the sender applies its own
  fallback (for `language`: `setLocale(choice)`).
- **UI language (ADR-020):** every user-visible chrome string (text, aria-label, title, alt) comes from the area's
  `src/<area>/strings.ts` (`export const t = defineStrings({ en, vi })`; `defineStrings` is imported nowhere else)
  and is written inside `followLocale(() => …)`, whose stop function runs in `destroy()`. The shell helpers take a
  string or a function: `createSheet(host, { title: () => t('title') })` and `addToolbarButton(toolbar, { label })`
  follow the language, and the close button reads "Close {title}" / "Đóng {title}" with the title in lower case.
  `src/i18n/catalogs.test.ts` scans every catalog: a missing, empty or extra key, different placeholders, leading or
  trailing white space, or "bạn" in Vietnamese fails the build. Vietnamese chrome avoids second-person pronouns and
  calls the character "anh ấy". The app name in the toast carries `lang="en"`. Sheets and dialogs take the active
  language from `<html lang>` (settings, diary and onboarding also set it on their root). Vietnamese content (the
  character's lines, notification titles and texts, "khò khò") always carries `lang="vi"` outside the debug panel.
  Dates and numbers use `Intl` with `getLocale()`; the diary keeps ISO dates and 24-hour times
  in both languages. Not translated: the debug panel and the app name. The e2e suite runs as an English device
  (`locale: 'en-US'`); language tests set their own context locale, and the check for English left in Vietnamese
  mode allows the brand, the endonyms, the "Language · Ngôn ngữ" label, "Hoodie", "chibi", "Android" and the
  loanwords "app", "web", "debug" and "internet".
- **Character placement:** the character SVG uses `viewBox="0 0 400 600"` in every pose, ground contact at
  (200, 590). `lie-sleep` draws the figure horizontally in the lower half (head and pillow on the left, blanket
  included); `sit-laptop` draws him seated (seat at y ≈ 440) with the laptop included; `cook` includes the ladle and
  pot. Props that touch the body (laptop, pillow, blanket, ladle, pot, cup) belong to the character (02); furniture
  belongs to the scene (03). The scene sets the CSS box of `characterSlot` (left, bottom, height in % of the stage)
  and its stacking between background and foreground layers for each (location, pose).
- **Test hooks:** stage root `data-testid="stage"` with `data-scene`, `data-location`, `data-lighting`,
  `data-pose`, `data-outfit` kept current by `main.ts`; character root `data-testid="character"`; hit zones carry
  `data-zone="<zone-id>"`; plus `data-testid` values `bubble`, `toast`, `wardrobe-button`, `wardrobe`,
  `outfit-<id>`, `outfit-auto`, `settings-button`, `settings`, `debug-panel`, `diary`.
- **Debug URL parameters (web only, handled in `main.ts`):** `?debug=1` shows the panel; `&at=YYYY-MM-DDTHH:MM`
  travels to that local time at start; `&speed=N` sets the clock speed; `&seed=<hex>` overrides the install seed for
  that page load (deterministic tests). Ignored in the Android build.
- **Stage geometry (decision 2026-12-04):** on portrait viewports the stage fills the whole screen (100vw × 100dvh,
  safe-area aware) with no bars; only viewports wider than 9:16 (tablet, desktop) get a centred 9:16 column. Scene
  art uses `viewBox="0 0 900 1950"` with `preserveAspectRatio="xMidYMid slice"`; important content stays inside the
  central safe area that remains visible from 9:16 to 9:21. `characterSlot` positions are percentages of the stage.
  Safe-area insets are exposed as `--sr-safe-top/right/bottom/left` in `src/styles/base.css` (= `env(safe-area-inset-*)`;
  session 05 maps Android WebView insets into them if `env()` reports 0).
- **Wardrobe rule (decision 2026-12-04):** an outfit pick is shown in the `stand` pose until the scene ends; special
  poses (`sleepy`, `cook`, `sit-laptop`, `lie-sleep`) keep their own outfit: while one is active the wardrobe sheet
  shows `data-testid="wardrobe-note"` (why, and "you can dress him again when he stands"), the outfit cards are
  `aria-disabled` and described by the note, a tap on one keeps the sheet open and focused on it (no `onPick`),
  and "Auto" stays available (QA-015).
- **Character rendering:** the idle breathing and sway run on an HTML wrapper `.sr-char-body` around the character
  SVG (Chrome cannot composite transforms on SVG elements, which forced a main-thread frame and an SVG layout on
  every vsync). Effects such as the sleep "z"s and the pot steam are HTML boxes in `.sr-char-rig` next to the body,
  never inside it (inside a scaled box they made every frame of the dark bedroom expensive, QA-016), placed in
  viewBox percentages and animating only `transform`/`opacity`. `CharacterController.element` stays the SVG and
  every test hook is unchanged. While the app is hidden the body animation is removed rather than paused.
- **Design tokens:** all UI chrome (toolbar, sheets, wardrobe, settings, bubble, toasts, onboarding, diary) uses the
  shared tokens in `src/styles/base.css` (`--sr-color-*`, `--sr-radius-*`, `--sr-shadow-*`, `--sr-space-*`,
  `--sr-text-*`, `--sr-leading-*`, `--sr-border-*`, `--sr-icon-*`, `--sr-duration-*`, `--sr-ease-out`, `--sr-z-*`,
  `--sr-safe-*`, `--sr-hover-lift`, `--sr-top-clearance`, plus component metrics such as `--sr-toolbar-*`,
  `--sr-sheet-*`, `--sr-bubble-*`, `--sr-toast-*`) and the Nunito font (`src/styles/fonts.css`, latin + vietnamese
  subsets); no raw colours or pixel sizes in chrome CSS (`src/styles/tokens.test.ts` enforces it for shell, bubble
  and toast). Art layers (scene overlays, character effects) keep their painted colours and board-relative units.
- **Sprites and placement (02 ↔ 03):** `src/assets/character/sprites.json` describes every sprite (full figures per
  pose/outfit, hero reaction variants, blink/glance/typing patches, wardrobe thumbnails) with its frame, ground contact,
  face anchors and hit zones. `sit-laptop`: cross-legged ON the bed, the crossed legs on the mattress front-top edge
  at y = 590 of the character viewBox (figure bounds x 69–320, y 193–590, laptop on the lap). `cook`: pot bottom at
  y ≈ 431; the scene's foreground counter edge sits at 428 so the pot rests on it. `src/assets/scenes/scenes.json`
  holds clock centre/radius, safe area, floor line, bed area and counter line per background, and its ambient
  effects (`fx`: glow, beam, bulbs, steam, traffic, sweep, leaves masked by a light map, cyclist).
- **Test hooks added by the areas:** `data-reaction="<ReactionId>"` on the character root while a reaction plays;
  a visually hidden `<time data-testid="scene-clock" datetime="YYYY-MM-DDTHH:MM">HH:MM</time>` placed over the painted
  clock face (local date-time).
- **Stacking:** `.sr-stage` is its own stacking context (`isolation: isolate`); scenes use z-index 0–3 inside it, the
  toolbar 10, the overlay 20; overlay layers use `--sr-z-bubble` (25) < `--sr-z-sheet` (30) < `--sr-z-debug` (40) <
  `--sr-z-toast` (60).

## 6. Algorithms
- **RNG**: `rngFor(...parts)` hashes `parts.join('|')` with xmur3 and returns a mulberry32 generator in [0, 1).
- **Scene table**: §3 of PROJECT.md, start inclusive, end exclusive; `start`/`end` are absolute local instants
  (night-chill spans midnight: 21:00 → 00:20 next day; sleep 00:20 → 08:00).
- **Lunch location**: `['office','cafe','kitchen'][floor(rngFor(seed,'lunch-location',dayKey)() * 3)]`.
  **Afternoon location**: lunch location if office or cafe, else `['office','cafe'][floor(rngFor(seed,'afternoon-location',dayKey)() * 2)]`.
  Kitchen ⇒ outfit `chef`, pose `cook`.
- **Afternoon times**: `r = rngFor(seed,'afternoon-times',dayKey)`; `x = floor(r()*240)`, `y = floor(r()*240)`;
  first = 13:00 + min(x, y) minutes; second = 13:00 + max(x, y) + 60 minutes. Range 13:00–17:59, gap ≥ 60 min.
- **Message cycle** per category: draw index `k` = `dayIndex` (morning, lunch) or `2*dayIndex + (slot-3)`
  (afternoon), where `dayIndex` = whole days since 2026-01-01 computed from the day key. `cycle = floor(k/50)`,
  `pos = k mod 50`, `perm = FisherYates([0..49], rngFor(seed, category, 'cycle', cycle))`; if the first element of
  a cycle equals the last element of the previous cycle, swap the first two. Text = `MESSAGES[category][perm[pos]]`.
  Both afternoon draws of a day are in the same cycle, so they always differ.
- **Notification ids**: `Number(dayKey.replaceAll('-', '')) * 10 + slot` (fits a 32-bit int until year 2147).
- **Plan contents**: `buildPlan` lists every item of the requested dates, including items earlier on the first day
  that are already past; the notifiers decide what fires. A missing prefs switch counts as on.
- **Interaction rules**: pose-aware — `sleepy` picks yawn or stretch 60 % of the time, `cook` picks stir-pot 50 %,
  `sit-laptop` picks type-faster 50 %; hop, spin and hug never play in those poses. Fixed-line scenes: `evening` uses
  puff-cheeks or surprised, `night-chill` type-faster, `sleep` turn-over or sleep-mumble. `resolveScene` keeps
  `start ≤ now` when a boundary falls into a DST gap.
- **Plan sync (Android)**: `getAll({ state: 'SCHEDULED' })`, compared by `extra = { v, category, dayKey, at }` plus
  title, body and exactness; cancel ids not in the plan or changed, schedule the missing ones with `schedule.at`,
  `allowWhileIdle: true`, channel `reminders`. Items due in less than 10 s are skipped; pending alarms that are due in
  less than 10 s or already past due are never cancelled. The sync never prompts for permission (it re-runs after the
  user grants it, and on resume) and is serialised. If exact alarms are denied it schedules with
  `isExactNotification: false` (inexact) and Settings/onboarding show a warning. The plugin's
  `LocalNotificationRestoreReceiver` restores alarms after a reboot (verified on an Android 16 emulator).
- **Web notifier**: holds the plan in memory; on every tick fires the items in `(min(lastCheck, now − 60 s), now]`
  (capped at 24 h back) that were not shown yet, so time travel at ×60/×600 never skips one; shown ids and lastCheck
  live in `sessionStorage`; a toast plus a browser notification when permitted (service worker `showNotification`).

## 7. Sleep diary ("khò khò") — analysis and design

### 7.1 The question
Log `{date-time, "khò khò"}` when she puts the phone down for the night; log nothing otherwise. Owner rules: the
night counts around 00:20; sleeping before 00:20 also counts (2026-12-04); no unlock for ≥ 20 minutes means asleep.
Does it need to run in the background, and how do we tell a real "phone off" apart from the screen lighting up for
a notification?

### 7.2 Android facts
- `ACTION_SCREEN_OFF` / `ACTION_SCREEN_ON` / `ACTION_USER_PRESENT` broadcasts can only be received by a receiver
  registered at runtime, i.e. while the app process is alive. Catching them all night needs a **foreground service**
  with a permanent notification (battery cost, killed by OEM battery savers) — that is "running in the background".
- Android itself logs device state changes in the usage-stats database. `UsageStatsManager.queryEvents()` returns
  `SCREEN_INTERACTIVE` (15), `SCREEN_NON_INTERACTIVE` (16), `KEYGUARD_SHOWN` (17), `KEYGUARD_HIDDEN` (18) since
  API 28, and `DEVICE_SHUTDOWN` (26) / `DEVICE_STARTUP` (27) since API 29. Reading them requires the special
  "Usage access" permission (`PACKAGE_USAGE_STATS`) that the user grants once in system settings. Events are kept
  only "for a few days".
- `KEYGUARD_HIDDEN` means the user unlocked the phone. A notification that wakes the screen produces
  `SCREEN_INTERACTIVE` → `SCREEN_NON_INTERACTIVE` **without** `KEYGUARD_HIDDEN`.
- `PowerManager.isInteractive()` tells whether the screen is on; checked when our Activity pauses/stops, `false`
  means the screen was turned off while the app was open.

### 7.3 Options
| Option | Background? | Reliability | Cost |
|---|---|---|---|
| A. Foreground service listening to SCREEN_OFF/USER_PRESENT | **Yes, all night** | High while not killed | Permanent notification, battery, OEM kills; conflicts with the owner's rule |
| B. Retroactive usage events, analysed when the app is opened | **No** | High (Android 9+), needs "Usage access" | One permission screen; history limited to a few days |
| C. Foreground only: screen turned off while the app is open | **No** | Only when the app is open at that moment | None |

**Decision (ADR-005): B as the primary source, C as a fallback; never A.**

### 7.4 Algorithm (`src/core/sleep/detect.ts`, pure, unit-tested)
For night key N (the evening date): `earliest` = N 18:00, `anchor` = N+1 00:20, `end` = N+1 08:00 (local).
Query events from N 12:00 to min(now, N+1 20:00).
1. Sort events. Build **unlocked sessions**: a session starts at `unlock` while the screen is on; it ends at the
   next `screen-off` or `shutdown`. If no `lock`/`unlock` event exists in the whole range (phone without a lock
   screen), a session is any `screen-on` → `screen-off` period of at least `noKeyguardMinSessionSeconds` (30 s);
   shorter wake-ups are treated as notifications.
2. Screen-on periods without an unlock are ignored (notification wake-ups, raise-to-wake, always-on display).
3. A **phone-free stretch** runs from a session end `E` to the next session start `Q(E)` (or to `now` while it is
   still going on).
4. Take the first stretch (smallest `E`) with `E < end`, `Q(E) − E ≥ quietMinutes` (20) and `Q(E) > anchor`: it is
   the night's sleep stretch. If `E ≥ earliest`, log `E`; if `E < earliest` (phone untouched since before 18:00),
   log nothing for that night and do not look further (a quick morning check is never logged as sleep). The
   `Q(E) > anchor` condition keeps a short break before 00:20 (shower, dinner) from counting while she still uses
   the phone around 00:20, and it makes a stretch that is still going on at 00:20 count with its real start
   (already asleep before 00:20). A screen-on while the keyguard is not showing (within the lock delay after a
   timeout) is real use when it lasts ≥ `noKeyguardMinSessionSeconds`.
5. If the data cannot decide yet (the stretch is still going on and is shorter than 20 minutes, or `now` < anchor
   for a stretch that started before it), the night is undecided and retried later. Return `E` (epoch ms) or `null`.
   `shutdown` ends a session, so a phone powered off for the night qualifies.
Examples: asleep at 23:10 until 07:30 → 23:10. Shower 21:30–22:10, phone until 00:40, then asleep → 00:40.
Phone down 00:10, unlocked 00:25, then asleep from 00:50 → 00:50. Untouched since 16:00 → nothing. Used all night
without a 20-minute break before 08:00 → nothing.

### 7.5 Runtime (`runSleepDiary`)
- On app start and resume, for each of the last 7 nights without an entry: if usage access is granted, run the
  detection on queried events and store `{ night, at, value: 'khò khò', source: 'usage-events' }` when found.
- Fallback C: the native plugin records a timestamp in SharedPreferences when the Activity pauses/stops while
  `isInteractive()` is false. `runSleepDiary` consumes them; a mark `E` with `earliest ≤ E < end` becomes a
  candidate. Without usage access, the first candidate of a night is committed when the app's next resume is
  ≥ 20 min later and after 00:20 (the user did not come back to the app); with usage access, candidates are
  discarded because B is authoritative.
- Idempotent: one entry per night (`sleep_log` key = night). Nothing else is logged.
- Web preview: no real events; the debug panel injects synthetic events through a fake `ScreenEventsPort`.

### 7.6 Known limits
Android 8 and older: only fallback C. Usage history older than a few days is lost if the app is not opened.
Fallback C cannot see other apps: a screen-off inside our app followed by use of other apps may be logged too early.
A stretch of ≥ 20 minutes that is still going on at 00:20 counts even if she was awake without the phone.
Some OEM ROMs may omit keyguard events; the no-lock heuristic then applies.

## 8. Data model and storage
- IndexedDB database `sleep-reminder`, **version 1**:
  | Store | keyPath | Value |
  |---|---|---|
  | `settings` | `key` | `{ key: SettingKey, value, updatedAt }` |
  | `sleep_log` | `night` | `SleepLogEntry` |
  | `sleep_candidates` | `at` | `{ night, at }` |
- Migrations: `openDB(name, VERSION, { upgrade(db, oldVersion) { switch (oldVersion) { case 0: …create v1… /* fall through */ } } })`.
  Only additive changes; never delete a store with user data; each new version adds a test that upgrades a
  populated previous version. An older app opening a newer database gets a `VersionError`; the app then runs
  read-only with defaults and never deletes the database; that read-only connection closes itself when an even
  newer version asks to upgrade (`versionchange`), so it never blocks an upgrade (QA-011).
- Limits: a few KB per year (one row per night); `navigator.storage.persist()` is requested on web.
- Concurrency: one tab/WebView. Each port method is one transaction; `addSleepEntryIfAbsent` uses `add` and treats
  `ConstraintError` as "already present", so concurrent backfills cannot duplicate a night.
- The web preview and the Android app have separate databases (different origins); nothing is shared or synced.
- Android `allowBackup="false"`, so the diary is not copied to cloud backups.
- Known limit (accepted 2026-12-04): after a hard crash or power loss in the middle of a write, the WebView's
  IndexedDB (LevelDB) log can keep a torn record. Chromium keeps appending to the same log, so later writes in that
  32 KiB block are dropped again at every start until the block fills; on the emulator only deleting the app's
  IndexedDB folder cured it. Rare on phones and low-stakes (settings, diary nights); a device-checklist item covers
  it. If it shows up on the real phone: a start-up read-back canary with export and a native reset before the
  WebView loads, or the diary in native storage.

## 9. Platform adapters
- `createPlatform()` returns the Android platform when `Capacitor.isNativePlatform()` is true, otherwise the web one.
- **Web**: IndexedDB storage, web notifier (toast + browser notification), fake screen events (debug injection),
  `navigator.vibrate` haptics.
- **Android**: IndexedDB storage (WebView), Capacitor LocalNotifications notifier, `ScreenEvents` plugin, haptics via
  `navigator.vibrate` (no extra plugin).
- **`ScreenEvents` plugin (Java, `android/app/src/main/java/.../ScreenEventsPlugin.java`)**, registered in
  `MainActivity` before `super.onCreate`:
  - `status()` → `{ supported: SDK_INT >= 28, granted: AppOps OPSTR_GET_USAGE_STATS == MODE_ALLOWED }`
  - `openSettings()` → `Settings.ACTION_USAGE_ACCESS_SETTINGS`
  - `query({ from, to })` → events of types 15, 16, 17, 18, 26, 27 only, as `{ type, at }`; the TS adapter maps
    15→`screen-on`, 16→`screen-off`, 17→`lock`, 18→`unlock`, 26→`shutdown`, 27→`startup`
  - `consumeForegroundScreenOffs()` → timestamps written in `handleOnPause/handleOnStop` when the screen is off
    (SharedPreferences `screen_events`)
  - Pure rules in `ScreenEventRules.java` (no Android classes): the six kept event types, marks closer than 5 s
    merged into one, at most 64 stored marks.
  - Manifest: `PACKAGE_USAGE_STATS` with `tools:ignore="ProtectedPermissions"`.
- Capacitor config: `appId: 'io.github.quocthai254.sleepreminder'`, `appName: 'Sleep Reminder'`, `webDir: 'dist'`.
- Edge-to-edge: Capacitor 8 SystemBars (`insetsHandling: 'css'`) passes real `env(safe-area-inset-*)` on WebView ≥ 140
  with `viewport-fit=cover` and pads the WebView natively on older ones, so `--sr-safe-*` stays correct (device check).
- Icons: adaptive launcher and round icon from 02's chibi foreground + monochrome stencil (864 px, also the Android 12+
  splash icon) over a vector gradient; the splash theme must extend `Theme.SplashScreen.IconBackground` for the pink
  circle to show; the status-bar small icon is a white moon + star vector (the chibi turns into a blob at 24 dp); no
  large colour icon in notifications because the plugin parcels the bitmap into every alarm's PendingIntent.
- The Android web build leaves out the web icons, the web manifest and their `<link>` tags (unused in the WebView).
- Notification channel `reminders`: its name and description follow the UI language; a rename re-creates the
  channel with the same id and importance, which keeps the user's own channel settings and every scheduled alarm
  (verified on the emulator). Android 7 has no channels: the plugin's `UNAVAILABLE` rejection counts as "no channel
  needed". The plugin also creates its own unused channel "Default" (id `default`); it shows in Android's
  notification settings and is harmless.
- Android Back (button and gesture): `src/platform/android/back.ts` acts on the last shown `[aria-modal="true"]`
  dialog: its `[data-back]` control if it has one (the diary's "‹ Settings"), else a cancelable Escape keydown on
  the dialog root; with no dialog open, `App.minimizeApp()` (the app keeps running, as Android does for a root
  activity). Every modal dialog is an `[aria-modal="true"]` root that closes on Escape handled on that root and is
  hidden or removed when closed; a future modal that ignores Escape would make Back do nothing while it is open.
- Force-stop (or an aggressive "cleaner" app) removes the app's alarms; the notification plugin re-arms every stored
  reminder at the next app start, and Android 15+ also sends BOOT_COMPLETED when an app leaves the stopped state. On
  Android 14 and older a quick reopen may skip the re-arm until a later open or a reboot (device checklist).

## 10. Security and privacy
- CSP in `index.html`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'`.
- No `eval`, no `innerHTML` with dynamic strings (text goes through `textContent`).
- No network calls, no third-party scripts; the Nunito font (OFL) is self-hosted.
- Android: the INTERNET permission is removed with `tools:node="remove"` (verified: the WebView loads the bundled
  assets from `https://localhost` without it on an Android 16 emulator); requested permissions are exactly
  POST_NOTIFICATIONS, USE_EXACT_ALARM, SCHEDULE_EXACT_ALARM (maxSdk 32), PACKAGE_USAGE_STATS and VIBRATE (plus
  RECEIVE_BOOT_COMPLETED and WAKE_LOCK from the notification plugin, and androidx.core's own signature-level
  `<applicationId>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, which grants nothing to other apps); only the launcher
  activity is exported (the
  androidx ProfileInstallReceiver is removed); `allowBackup="false"` plus data-extraction rules.
- Usage events are reduced to six device-state types before leaving native code; no package names cross the bridge.
- Release keystore only outside the repository and outside every git working tree (local file referenced by
  `ANDROID_KEYSTORE_FILE`, or GitHub Secrets). `npm run android:release` takes the four signing values only from the
  environment, never prints or stores them, gives them only to the Gradle run, refuses the Android debug certificate
  and an APK over 15 MB, and prints the APK's size and SHA-256 and the certificate's SHA-256 (it needs a build-tools
  folder with `lib/apksigner.jar`; the newest is used). Gradle keeps the key alias in its gitignored task history
  (`android/.gradle`), and its daemon log (GRADLE_USER_HOME, outside the repo) keeps the alias and the keystore path
  when signing fails; no password is written anywhere (verified with a correct and a wrong key password). In CI the
  signing secrets reach only the two steps that use them (QA-014).
- The Capacitor CLI's opt-out telemetry never runs: `scripts/android.mjs` runs the CLI non-interactively.

## 11. Performance budget
| Metric | Budget |
|---|---|
| Code (HTML+JS+CSS+fonts), gzip | ≤ 150 KB (`npm run check:size`) |
| Each image (WebP) | ≤ 350 KB; all images ≤ 6 MB, counted once by content hash over the build plus committed art in `src/assets` not yet in the build; only the current background and sprite load first, the rest is prefetched on idle |
| Idle animation | ≥ 55 fps at 4× CPU throttle, 390×844 |
| Interaction to first reaction frame | ≤ 100 ms |
| Memory | ≤ 100 MB JS heap |
| APK | ≤ 15 MB |
| Cold start (Android, mid-range) | ≤ 2 s to first scene frame |

Cold start design (AC9.2): the first frame needs only the current painting (plus the kitchen counter) and the
character sprite on screen, both fetched with `fetchpriority="high"`; the first painting appears without a fade.
Nothing of the character loads before the first `setPose`/`setOutfit`. After that frame, at idle moments and one
image at a time: the scene's ambient overlays (light maps imported with `?no-inline`, the cyclist), then the
character's patches and idle frames, hero reaction variants and finally the wardrobe thumbnails (once per run);
the next scenes' paintings are prefetched only in a scene's last 3 minutes (decoded only when the next place is
certain). Ambient effects avoid per-frame filters (the leaf shadows use pre-softened gradients; an SVG blur cost
half the frame rate). `performance.mark('sr:character-shown')` marks the first sprite on screen; the e2e check
E-MOT-06 keeps the first painted frame under 2.5 s at 4× CPU throttle (measured ≈ 0.6–0.9 s on a desktop). On the
software-GPU emulator the first paint now needs 2 images (341 KiB) instead of 6–11, but its timings (3–20 s) were
dominated by host load, so the ≤ 2 s target is confirmed on the real phone (device checklist). With the character
body and rig, every scene runs at about 1–2 layouts per second instead of 60 in the sleep and kitchen scenes, and the
quiet-machine perf run (`node tests/e2e/perf-run.ts`, Playwright trace screencast on, which is stricter than a phone)
gives 58–60 fps in every scene and a first painted frame of ≈ 0.55–0.6 s at 4× CPU throttle.

## 12. Configuration, build and deployment
- npm scripts: `dev` (Vite on 127.0.0.1:5173), `build`, `preview` (127.0.0.1:4173), `lint`, `format`,
  `format:check`, `typecheck`, `test`, `e2e`, `check:denylist`, `check:lockfile`, `check:size`, `verify`
  (= lint + format:check + typecheck + test + build + all checks), later `android:sync`, `android:build` (05).
- Build target: `VITE_TARGET=web` (default) or `android` (strips the debug panel).
- `.npmrc`: `save-exact=true`, `omit-lockfile-registry-resolved=true` (ADR-008).
- Workflows: `ci.yml` (push and pull request: `npm ci`, `npm run verify`, Playwright Chromium e2e),
  `android.yml` (push to `main`, tags `v*`, branches `ci/**`, manual: build the debug APK artifact; signed release
  APK on tags when signing secrets exist. That APK goes to the tag's GitHub Release only while the release has no
  `.apk` asset, so a published APK is never replaced; for a tag without a release the job creates one with its own
  build, which is why `v*` tags are only created by publishing a validated release, ADR-024).
- Web review: local only (owner decision 2026-12-04, ADR-007): `npm run dev` → http://127.0.0.1:5173/?debug=1, or
  `npm run build && npm run preview` → http://127.0.0.1:4173/. The supervisor serves a reviewed snapshot on
  127.0.0.1 for the owner; nothing is published as a website.
- Release signing secrets (G4): `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`
  in GitHub Secrets for CI, or a local keystore referenced by `ANDROID_KEYSTORE_FILE` for local release builds.
- Android builds: `npm run android:sync` (web build with `VITE_TARGET=android` + `cap sync`), `npm run android:build`
  (also `gradlew assembleDebug --no-daemon`, prints the APK size) and `npm run android:release` (signed release APK,
  see §10) via `scripts/android.mjs`, which checks that `JAVA_HOME` is a JDK ≥ 21 and `ANDROID_HOME`/`ANDROID_SDK_ROOT`
  exists, stores no paths and runs the Capacitor CLI non-interactively (also in `android.yml`). versionName/versionCode
  come from package.json. The local toolchain (Temurin 21, Android SDK 36, build-tools 35/36, emulator) lives outside
  the repository in the workbench `_toolchain` folder. `gradle-wrapper.jar` matches the official Gradle 8.14.3
  checksum and `distributionSha256Sum` pins the distribution.
- Releases (G4): the supervisor builds the signed APK locally from a reviewed SHA (`npm run android:release`), has it
  validated (QA release check; emulator or device smoke test, including the update over the previous version) and
  publishes it with the owner's account as GitHub Release `v<version>`: the tag is on that SHA and
  `sleep-reminder-v<version>.apk` is the only asset. The public download must be byte-identical to the validated
  file (SHA-256 in the QA verdict). Every change ships as a new version with a higher versionCode, signed with the
  same key (ADR-023, ADR-024).
- Verify commands for every task: `npm ci && npm run verify && npm run e2e`.

## 13. Testing strategy
- Unit (Vitest): every pure module in `src/core`, `src/content` (counts, verbatim sentences, no duplicates),
  storage migrations (fake-indexeddb), platform adapters with mocked Capacitor plugins.
- E2E (Playwright, 390×844 touch): scene per time via `?debug=1&at=…`, interactions per zone, wardrobe override and
  expiry, fixed lines, debug panel, notification toast, sleep diary with injected events, no network requests.
- Android: CI build; manual device checklist in `docs/TEST_PLAN.md` (notifications with screen off, reboot,
  exact-alarm denial, usage access on/off, screen-off scenarios).
- QA validates a clean snapshot (`git archive <sha>`) outside the repository before anything is pushed.

## 14. Decision log (ADRs)
| ADR | Decision | Reason / alternatives |
|---|---|---|
| 001 | Web app (TS + Vite) wrapped by Capacitor for Android | Owner wants a web preview during development and one codebase; alternatives: native Kotlin (no web preview), Flutter (heavier, no simple web parity) |
| 002 | Local scheduled notifications, no push server | No server/account/cost, exact times, works offline, nothing runs in the background; FCM + cron rejected (needs Firebase account and a scheduler, GitHub cron is late by minutes to hours) |
| 003 | Deterministic seeded daily randomness | Preview, app and tests agree; nothing stored per day |
| 004 | ~~Layered parametric SVG character~~ — superseded by ADR-017 | Agent-drawn vector art did not reach the quality the owner expects |
| 005 | Sleep diary from retroactive usage events + foreground fallback; no background service | See §7 |
| 006 | Local-only IndexedDB via `idb`; no backend; no INTERNET permission if possible | Privacy, zero cost; SQLite plugin rejected as heavier |
| 007 | GitHub Actions (CI, APK) + GitHub Releases on the public repository; web review on localhost only | Free; owner decision 2026-12-04: no public web hosting (a GitHub Pages site was enabled briefly and removed) |
| 008 | `omit-lockfile-registry-resolved=true` and a lockfile guard | Dev machine uses an internal npm proxy; CI uses the public registry; no internal hosts in tracked files |
| 009 | English repository and UI chrome; Vietnamese character/notification content, owner sentences verbatim | Owner rule + owner-specified content; the chrome became switchable English/Vietnamese with ADR-020 |
| 010 | One worktree and branch per session; session 01 integrates by merge; supervisor reviews, QA validates the exact SHA, supervisor pushes by SHA | Parallel work without a shared index; nothing unreviewed reaches `main` |
| 011 | 00:00–00:20 extends night-chill | Gap in the owner's timeline |
| 012 | Outfit override lasts until the next scene boundary | Time-of-day looks stay meaningful; easy to change |
| 013 | TypeScript 6.0.x | typescript-eslint compatibility; revisit for 7.x |
| 014 | Commit identity QuocThai254 with the GitHub noreply e-mail; only the owner's personal account touches the repository | Owner's account; no work identity, e-mail or company information anywhere (owner decision 2026-12-04) |
| 015 | Sleep diary logs the start of the first ≥ 20-minute phone-free stretch that covers 00:20 or starts before 08:00 (not before 18:00) | Owner decision 2026-12-04: sleeping before 00:20 also counts; 20-minute quiet period; the 00:20 anchor ignores short evening breaks (§7.4) |
| 016 | Child sessions run in autopilot | Owner decision 2026-12-04 |
| 017 | Raster art generated from the owner-approved concept (character sprites per pose/outfit + hero reaction variants, backgrounds per location with lighting edits), animated in code (transforms, overlays, variant swaps) | Owner decision 2026-12-04 ("hãy làm đẹp hơn"); quality and likeness; cost: a few MB of WebP instead of tens of KB of SVG |
| 018 | Wardrobe picks show only in the `stand` pose; special poses keep their outfit | Raster art per pose; avoids 40 extra sprites; most of the waking day uses `stand` |
| 019 | Request the VIBRATE permission | `navigator.vibrate` in the Android WebView needs it for AC4.4 haptics; normal permission, granted at install, no prompt |
| 020 | UI language switchable English / Vietnamese: a small in-house core (`src/i18n`) with typed per-area catalogs, device default, saved choice, live re-render; character lines, notification texts and the debug panel stay as they are | Owner request 2026-12-04; supersedes the English-only chrome of ADR-009. A library (i18next etc.) was rejected: two languages and a few hundred strings do not justify ~40 KB; typed catalogs make a missing translation a compile error |
| 021 | Outfits changed to the owner's feedback: `ao-dai` removed, `date-suit` renamed `suit` (no rose, no tie), new `date-night`; still ten. Stored values with an unknown outfit id are treated as none and cleared | Owner feedback 2026-12-04; a wardrobe pick lasts only until its scene ends, so clearing loses nothing; an unknown saved `language` instead stays saved (it may come from a newer version) |
| 022 | Notification plan horizon 90 days (was 30) | Owner priority 2026-12-05: free and running without maintenance. The plan is refilled only when the app opens (no background work), so a 30-day horizon stopped reminders after a month without opening the app; 90 days keeps ≤ 360 alarms under Android's 500-per-app cap, and the diff-based sync keeps later opens cheap. A self-rescheduling native receiver was rejected (it would duplicate the message selection in Java) |
| 023 | Release signing key: PKCS12, RSA 4096, alias `sleep-reminder`, valid until 2054, kept with its password in the workbench `_keys` folder outside every git tree; the owner backs it up | Future updates must be signed with the same key to install over the app without losing its data; certificate SHA-256 a8fd7a1c…f95047fa |
| 024 | A published release APK is never replaced: every change ships as a new version (higher versionCode, same key), and the CI release job uploads an APK only to a release that has no `.apk` asset (no `--clobber`). `v*` tags are created only by publishing a validated release, never pushed on their own | 2026-12-06, after `v1.0.1` was published: had Actions and the signing secrets ever been enabled, the job would have overwritten the validated asset with a different build under the same name (fixed in 8c127d0, merge b0ee088). An unchanging asset keeps the SHA-256 in the QA verdict true for every download. The job still creates a release for a tag that has none, with its own build; that path stays unused because tags only come from publishing (kept instead of a workflow change while Actions are unavailable and no signing secrets exist) |

/**
 * Test hooks used by the e2e suite (owner: session 06).
 *
 * `TEST_IDS` is the contract (src/contracts/conventions.ts, ARCHITECTURE §5.1). `AREA_HOOKS`,
 * `DEBUG_HOOKS`, `SCENE_HOOKS` and `CHARACTER_HOOKS` are hooks an area shipped outside the contract
 * (read from its code), most of them at QA's request. Rename here if an id changes.
 */
import type { NotificationCategory, SceneId } from '../../../src/contracts/index.ts';

export { TEST_IDS } from '../../../src/contracts/index.ts';

/** Shipped by session 05 (T44): src/ui/settings, src/ui/diary, src/ui/onboarding. */
export const AREA_HOOKS = {
  /** `<input type="checkbox" role="switch">`, checked = on. */
  notify: (category: NotificationCategory) => `notify-${category}`,
  notificationStatus: 'notification-status',
  notificationAllow: 'notification-allow',
  exactAlarmWarning: 'exact-alarm-warning',
  testNotification: 'test-notification',
  usageStatus: 'usage-status',
  usageAccess: 'usage-access',
  openDiary: 'open-diary',
  resetOutfit: 'reset-outfit',
  appVersion: 'app-version',
  /** `<ul>`; one `<li data-night>` per entry, newest first. */
  diaryList: 'diary-list',
  /** First tap asks for confirmation, the second deletes. */
  diaryClear: 'diary-clear',
  /** First-run flow (src/ui/onboarding): the dialog, its primary button and "Not now". */
  onboarding: 'onboarding',
  onboardingNext: 'onboarding-next',
  onboardingSkip: 'onboarding-skip',
} as const;

/** Shipped by session 04 (T15): src/ui/debug. Selectors inside `[data-testid="debug-panel"]`. */
export const DEBUG_HOOKS = {
  /** Tabs: `time`, `plan`, `diary`, `app`. */
  tab: (tab: 'time' | 'plan' | 'diary' | 'app') => `[role="tab"][data-tab="${tab}"]`,
  sceneJump: (scene: SceneId) => `button[data-scene="${scene}"]`,
  speed: (speed: 1 | 60 | 600) => `button[data-speed="${speed}"]`,
  /** `now`, `next-scene`, `next-notification`, `run-diary`, `clear-events`, `clear-diary`, `reset` (two taps). */
  action: (name: string) => `button[data-action="${name}"]`,
  /** `<input type="datetime-local">` in a form submitted with Enter or "Go". */
  dateTime: 'debug-datetime',
  notify: (category: NotificationCategory) => `button[data-notify="${category}"]`,
  /** One `button[data-id]` per planned notification of the next `PLAN_DAYS` days, from today. */
  plan: 'debug-plan',
  /** Sleep presets: one night of screen events each; applying one runs the diary. */
  preset: (id: string) => `button[data-preset="${id}"]`,
  diaryEntries: 'debug-diary-entries',
  seed: 'debug-seed',
} as const;

/** Shipped by session 03 (T30–T33): src/scenes. */
export const SCENE_HOOKS = {
  /**
   * `<time data-testid="scene-clock" datetime="YYYY-MM-DDTHH:MM">`: the wall clock's time, visually
   * hidden in the box of the painted clock face (full datetime since bc79997, QA-013).
   */
  sceneClock: 'scene-clock',
} as const;

/** Shipped by session 02 (T23, T24): src/character, src/ui/wardrobe. */
export const CHARACTER_HOOKS = {
  /** Attribute on the character root while a reaction plays: `data-reaction="<id>"`. */
  reactionAttribute: 'data-reaction',
  /** The note of the wardrobe sheet in special poses, where picks are ignored (ADR-018). */
  wardrobeNote: 'wardrobe-note',
} as const;

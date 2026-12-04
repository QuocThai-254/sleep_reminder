/**
 * Entry-point signatures of every area (ARCHITECTURE §5 "Area entry points").
 * Each `src/<area>/index.ts` implements these; `src/app/entry-points.ts` checks the
 * conformance at compile time so a replaced stub cannot drift from the contract.
 */
import type { InteractionDecision, InteractionEvent, ReactionId } from './interaction';
import type { Locale, StringCatalog, StringCatalogs, Translate } from './i18n';
import type { NotificationCategory, NotificationPrefs, PlannedNotification } from './notifications';
import type { OutfitId, OutfitMeta } from './outfit';
import type { Platform } from './platform';
import type { PoseId, SceneState } from './scene';
import type { ScreenEvent, SleepDetectConfig } from './sleep';
import type { Clock, DayKey } from './time';

// ---------------------------------------------------------------- character (02)

/** Parametric look of the chibi (PROJECT AC3.1). */
export interface Appearance {
  skin: string;
  hairColor: string;
  hairStyle: string;
  eyeColor: string;
  glasses: boolean;
}

export interface CharacterController {
  /** Root SVG: `viewBox="0 0 400 600"`, `data-testid="character"`, hit zones carry `data-zone`. */
  readonly element: SVGSVGElement;
  setPose(pose: PoseId): void;
  setOutfit(outfit: OutfitId): void;
  /** Resolves when the reaction finished or was interrupted. */
  play(reaction: ReactionId): Promise<void>;
  /**
   * Gesture and zone recognition lives in the character.
   * @returns a function that removes the listener.
   */
  onInteract(cb: (e: InteractionEvent) => void): () => void;
  setPaused(paused: boolean): void;
  destroy(): void;
}

/** `createCharacter(host, opts)` */
export type CreateCharacter = (
  host: HTMLElement,
  opts: { reducedMotion: boolean; appearance?: Partial<Appearance> },
) => CharacterController;

/** `OUTFITS`: the ten wardrobe entries in display order. */
export type OutfitList = readonly OutfitMeta[];

/** `createOutfitThumbnail(outfit)` */
export type CreateOutfitThumbnail = (outfit: OutfitId) => SVGSVGElement;

// ---------------------------------------------------------------- ui/wardrobe (02)

export interface WardrobeController {
  open(): void;
  close(): void;
  destroy(): void;
}

/** `createWardrobe(host, opts)` */
export type CreateWardrobe = (
  host: HTMLElement,
  opts: { current(): OutfitId | 'auto'; onPick(choice: OutfitId | 'auto'): void },
) => WardrobeController;

// ---------------------------------------------------------------- scenes (03)

export interface SceneView {
  /** Box the character mounts into; the scene sets its position and stacking (§5.1). */
  readonly characterSlot: HTMLElement;
  show(state: SceneState): void;
  setPaused(paused: boolean): void;
  destroy(): void;
}

/** `createSceneView(host, opts)` */
export type CreateSceneView = (
  host: HTMLElement,
  opts: { clock: Clock; reducedMotion: boolean },
) => SceneView;

// ---------------------------------------------------------------- core (04)

/** The app clock with debug time travel: `ReturnType<typeof createClock>`. */
export interface TimeTravelClock extends Clock {
  /** Continues from `to` at the current speed. */
  travel(to: Date): void;
  /** Virtual milliseconds per real millisecond (1, 60, 600…). */
  setSpeed(speed: number): void;
  /** Back to the device time at speed 1. */
  reset(): void;
  /** Current offset from the device time and speed (persisted as `debugClock`). */
  state(): { offsetMs: number; speed: number };
}

/** `createClock()` */
export type CreateClock = () => TimeTravelClock;
/** `dayKeyOf(d)` */
export type DayKeyOf = (d: Date) => DayKey;
/** `rngFor(...parts)`: seeded generator of numbers in [0, 1) (ARCHITECTURE §6). */
export type RngFor = (...parts: string[]) => () => number;
/** `resolveScene(now, seed)` */
export type ResolveScene = (now: Date, seed: string) => SceneState;
/** `buildPlan(from, days, seed, prefs)` */
export type BuildPlan = (
  from: Date,
  days: number,
  seed: string,
  prefs: NotificationPrefs,
) => PlannedNotification[];
/** `decideInteraction(state, e, rand)` */
export type DecideInteraction = (
  state: SceneState,
  e: InteractionEvent,
  rand: () => number,
) => InteractionDecision;

// ---------------------------------------------------------------- content (04)

/** `MESSAGES`: exactly 50 per category; the owner's sentence is #1 (PROJECT AC2.2). */
export type Messages = Record<NotificationCategory, readonly string[]>;
/** `NOTIFICATION_TITLES` */
export type NotificationTitles = Record<NotificationCategory, string>;
/** `REACTION_LINES`: at least 3 lines per reaction (PROJECT AC4.2). */
export type ReactionLines = Record<ReactionId, readonly string[]>;
/** `FIXED_LINES`: verbatim owner lines (PROJECT AC4.3). */
export interface FixedLines {
  evening: string;
  nightChill: string;
  sleep: string;
}

// ---------------------------------------------------------------- ui/debug (04)

/** `mountDebugPanel(host, deps)`: web preview only; returns an unmount function. */
export type MountDebugPanel = (
  host: HTMLElement,
  deps: { clock: TimeTravelClock; platform: Platform; seed: string },
) => () => void;

// ---------------------------------------------------------------- core/sleep (05)

/** Epoch-ms bounds of a night (ARCHITECTURE §7.4). */
export interface NightBounds {
  earliest: number;
  anchor: number;
  end: number;
}
/** `nightWindow(night, cfg)` */
export type NightWindow = (night: DayKey, cfg?: Partial<SleepDetectConfig>) => NightBounds;
/** `detectSleepOnset(events, night, nowMs, cfg)`: epoch ms of the sleep onset, or `null`. */
export type DetectSleepOnset = (
  events: readonly ScreenEvent[],
  night: DayKey,
  nowMs: number,
  cfg?: Partial<SleepDetectConfig>,
) => number | null;

// ---------------------------------------------------------------- platform (05)

/** `createPlatform()` */
export type CreatePlatform = () => Promise<Platform>;
/** `runSleepDiary(deps)` */
export type RunSleepDiary = (deps: {
  platform: Platform;
  clock: Clock;
}) => Promise<{ added: number }>;

// ---------------------------------------------------------------- ui/settings, ui/onboarding (05)

/** `mountSettings(host, deps)` */
export type MountSettings = (
  host: HTMLElement,
  deps: { platform: Platform; clock: Clock },
) => { open(): void; destroy(): void };
/** `runOnboarding(host, deps)` */
export type RunOnboarding = (host: HTMLElement, deps: { platform: Platform }) => Promise<void>;

// ---------------------------------------------------------------- i18n (01)

/** `defineStrings({ en, vi })`: one area's chrome strings, kept in `src/<area>/strings.ts`. */
export type DefineStrings = <const E extends StringCatalog>(
  catalogs: StringCatalogs<E>,
) => Translate<E>;
/** `followLocale(render)`: runs `render` now and after every language change; returns a stop function. */
export type FollowLocale = (render: (locale: Locale) => void) => () => void;
/** `getLocale()`: the active UI language. */
export type GetLocale = () => Locale;
/** `setLocale(locale)`: switches the UI language; every `followLocale` render runs again at once. */
export type SetLocale = (locale: Locale) => void;
/** `deviceLocale(preferred?)`: the first app language among the device's preferred languages, else English. */
export type DeviceLocale = (preferred?: readonly string[]) => Locale;
/** `resolveLocale(saved, device?)`: the saved language, or the device's when none (or an unknown one) is saved. */
export type ResolveLocale = (saved: unknown, device?: Locale) => Locale;

// ---------------------------------------------------------------- ui/shell, ui/bubble, ui/toast (01)

export interface ShellParts {
  /** 9:16 stage; root of the scene, carries the `data-*` test hooks. */
  stage: HTMLElement;
  /** Layer above the stage for the bubble, toasts and sheets. */
  overlay: HTMLElement;
  /** Bar for the action buttons (wardrobe, settings). */
  toolbar: HTMLElement;
}
/** `createShell(root)` */
export type CreateShell = (root: HTMLElement) => ShellParts;

export interface BubbleController {
  /** Shows `text` (replacing any current line) for `ms` milliseconds. */
  say(text: string, ms?: number): void;
  clear(): void;
}
/** `createBubble(host)` */
export type CreateBubble = (host: HTMLElement) => BubbleController;

export interface ToastController {
  /** Shows a phone-notification-like banner. */
  show(title: string, body: string): void;
}
/** `createToast(host)` */
export type CreateToast = (host: HTMLElement) => ToastController;

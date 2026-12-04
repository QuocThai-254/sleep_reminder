/**
 * Compile-time check that every area entry point matches its contract (ARCHITECTURE §5).
 * `npm run typecheck` fails here when a replaced stub drifts from `src/contracts/`.
 */
import type * as character from '../character';
import type * as content from '../content';
import type {
  Appearance,
  BuildPlan,
  CharacterController,
  CreateBubble,
  CreateCharacter,
  CreateClock,
  CreateOutfitThumbnail,
  CreatePlatform,
  CreateSceneView,
  CreateShell,
  CreateToast,
  CreateWardrobe,
  DayKeyOf,
  DecideInteraction,
  DefineStrings,
  DetectSleepOnset,
  DeviceLocale,
  FixedLines,
  FollowLocale,
  GetLocale,
  Messages,
  MountDebugPanel,
  MountSettings,
  NightWindow,
  NotificationTitles,
  OutfitList,
  ReactionLines,
  ResolveLocale,
  ResolveScene,
  RngFor,
  RunOnboarding,
  RunSleepDiary,
  SceneView,
  SetLocale,
} from '../contracts';
import type * as core from '../core';
import type * as sleep from '../core/sleep';
import type * as i18n from '../i18n';
import type * as platform from '../platform';
import type * as scenes from '../scenes';
import type * as bubble from '../ui/bubble';
import type * as debug from '../ui/debug';
import type * as onboarding from '../ui/onboarding';
import type * as settings from '../ui/settings';
import type * as shell from '../ui/shell';
import type * as toast from '../ui/toast';
import type * as wardrobe from '../ui/wardrobe';

type Implements<Actual extends Expected, Expected> = [Actual, Expected];

export type EntryPointConformance = [
  Implements<character.Appearance, Appearance>,
  Implements<character.CharacterController, CharacterController>,
  Implements<typeof character.createCharacter, CreateCharacter>,
  Implements<typeof character.OUTFITS, OutfitList>,
  Implements<typeof character.createOutfitThumbnail, CreateOutfitThumbnail>,
  Implements<typeof wardrobe.createWardrobe, CreateWardrobe>,
  Implements<scenes.SceneView, SceneView>,
  Implements<typeof scenes.createSceneView, CreateSceneView>,
  Implements<typeof core.createClock, CreateClock>,
  Implements<typeof core.dayKeyOf, DayKeyOf>,
  Implements<typeof core.rngFor, RngFor>,
  Implements<typeof core.resolveScene, ResolveScene>,
  Implements<typeof core.buildPlan, BuildPlan>,
  Implements<typeof core.decideInteraction, DecideInteraction>,
  Implements<typeof content.MESSAGES, Messages>,
  Implements<typeof content.NOTIFICATION_TITLES, NotificationTitles>,
  Implements<typeof content.REACTION_LINES, ReactionLines>,
  Implements<typeof content.FIXED_LINES, FixedLines>,
  Implements<typeof debug.mountDebugPanel, MountDebugPanel>,
  Implements<typeof sleep.nightWindow, NightWindow>,
  Implements<typeof sleep.detectSleepOnset, DetectSleepOnset>,
  Implements<typeof platform.createPlatform, CreatePlatform>,
  Implements<typeof platform.runSleepDiary, RunSleepDiary>,
  Implements<typeof settings.mountSettings, MountSettings>,
  Implements<typeof onboarding.runOnboarding, RunOnboarding>,
  Implements<typeof i18n.defineStrings, DefineStrings>,
  Implements<typeof i18n.followLocale, FollowLocale>,
  Implements<typeof i18n.getLocale, GetLocale>,
  Implements<typeof i18n.setLocale, SetLocale>,
  Implements<typeof i18n.deviceLocale, DeviceLocale>,
  Implements<typeof i18n.resolveLocale, ResolveLocale>,
  Implements<typeof shell.createShell, CreateShell>,
  Implements<typeof bubble.createBubble, CreateBubble>,
  Implements<typeof toast.createToast, CreateToast>,
];

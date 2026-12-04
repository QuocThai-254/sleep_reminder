/**
 * Composition root (ARCHITECTURE §4, §5.1). Areas are wired only through their entry points, so this
 * file does not change when an area replaces its stub.
 */
import './styles/base.css';
import { parseDebugParams } from './app/params';
import { readDebugClock } from './app/debug-clock';
import { startLanguage } from './app/language';
import { readOutfitOverride, wardrobeChoice } from './app/outfit-override';
import { claimSettingsChanges } from './app/settings-events';
import { generateInstallSeed, sceneChanged, setStageHooks } from './app/stage';
import { t } from './app/strings';
import { createCharacter } from './character';
import type { NotificationPrefs, OutfitId, OutfitOverride, SceneState } from './contracts';
import { NOTIFICATION_CATEGORIES, NOTIFY_EVENT, PLAN_DAYS, TEST_IDS } from './contracts';
import { buildPlan, createClock, decideInteraction, resolveScene, rngFor } from './core';
import { createPlatform, runSleepDiary } from './platform';
import { createSceneView } from './scenes';
import { createBubble } from './ui/bubble';
import { runOnboarding } from './ui/onboarding';
import { mountSettings } from './ui/settings';
import { addToolbarButton, createShell } from './ui/shell';
import { createToast } from './ui/toast';
import { createWardrobe } from './ui/wardrobe';

const TICK_MS = 1000;
const PLAN_SYNC_MS = 10 * 60 * 1000;
const ALL_NOTIFICATIONS_ON = Object.fromEntries(
  NOTIFICATION_CATEGORIES.map((category) => [category, true]),
) as NotificationPrefs;

const report = (error: unknown): void => {
  console.error('Sleep Reminder:', error);
};

async function main(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) throw new Error('Missing #app element.');
  // Debug URL parameters exist only in the web preview (§5.1).
  const debug =
    import.meta.env.VITE_TARGET === 'android' ? null : parseDebugParams(window.location.search);

  // 1. Platform and install seed (`&seed=` overrides it for this page load only).
  const platform = await createPlatform();
  const { storage } = platform;
  let installSeed = await storage.getSetting('installSeed');
  if (!installSeed) {
    installSeed = generateInstallSeed();
    await storage.setSetting('installSeed', installSeed);
  }
  const seed = debug?.seed ?? installSeed;

  // 2. Clock; the web preview restores the saved debug time travel, then applies `&at=` and `&speed=`.
  const clock = createClock();
  if (debug) {
    // A saved travel this version cannot apply is read as none and cleared (QA-012).
    const saved = await readDebugClock(storage, report);
    if (saved) {
      clock.reset();
      clock.travel(new Date(clock.now().getTime() + saved.offsetMs));
      clock.setSpeed(saved.speed);
    }
    if (debug.at) clock.travel(debug.at);
    if (debug.speed !== null) clock.setSpeed(debug.speed);
    clock.onJump(() => {
      storage.setSetting('debugClock', clock.state()).catch(report);
    });
  }

  // 3. UI language: the saved choice, else the device's; `<html lang>` and the Android channel name follow.
  // Set before the views, so they start in it.
  const language = await startLanguage({
    storage,
    notifier: platform.notifier,
    root: document.documentElement,
    events: window,
    report,
  });

  // 4. Views.
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shell = createShell(root);
  const sceneView = createSceneView(shell.stage, { clock, reducedMotion });
  const character = createCharacter(sceneView.characterSlot, { reducedMotion });
  const bubble = createBubble(shell.overlay, {
    // The tail points at the head hit zone (§5.1 data-zone convention).
    anchor: () => character.element.querySelector('[data-zone="head"]'),
  });
  const toast = createToast(shell.overlay);
  window.addEventListener(NOTIFY_EVENT, (event) => {
    toast.show(event.detail.title, event.detail.body);
  });

  // 5. Tick: scene, outfit, test hooks, due web notifications, plan refresh.
  let scene: SceneState | null = null;
  let shownOutfit: OutfitId | null = null;
  // A pick saved by an older version may name an outfit that no longer exists: read as none, cleared.
  let outfitOverride: OutfitOverride | null = await readOutfitOverride(storage, report);
  let planSyncedAt = Number.NEGATIVE_INFINITY;
  let planSyncRunning = false;

  const syncPlan = async (now: Date): Promise<void> => {
    if (planSyncRunning) return;
    planSyncRunning = true;
    planSyncedAt = now.getTime();
    try {
      const prefs = (await storage.getSetting('notificationPrefs')) ?? ALL_NOTIFICATIONS_ON;
      await platform.notifier.sync(buildPlan(now, PLAN_DAYS, seed, prefs));
      await storage.setSetting('planSyncedAt', now.toISOString());
    } finally {
      planSyncRunning = false;
    }
  };

  const tick = (): void => {
    const now = clock.now();
    const next = resolveScene(now, seed);
    if (sceneChanged(scene, next)) {
      sceneView.show(next);
      character.setPose(next.pose);
    }
    scene = next;
    // A wardrobe pick lasts until the end of its scene, then Auto resumes (ADR-012).
    if (outfitOverride && Date.parse(outfitOverride.until) <= now.getTime()) {
      outfitOverride = null;
      storage.setSetting('outfitOverride', null).catch(report);
    }
    const outfit = outfitOverride?.outfit ?? next.defaultOutfit;
    if (outfit !== shownOutfit) {
      character.setOutfit(outfit);
      shownOutfit = outfit;
    }
    setStageHooks(shell.stage, next, outfit);
    platform.notifier.checkDue?.(now);
    if (Math.abs(now.getTime() - planSyncedAt) >= PLAN_SYNC_MS) syncPlan(now).catch(report);
  };

  // 6. Interaction: character → rules → reaction, bubble, haptics.
  const rand = rngFor(seed, 'interactions');
  character.onInteract((event) => {
    if (!scene) return;
    const decision = decideInteraction(scene, event, rand);
    void character.play(decision.reaction);
    if (decision.line) bubble.say(decision.line);
    platform.haptics();
  });

  // 7. Wardrobe and settings. Another area that saves a setting applied here announces it (§5.1):
  // claim the event, then re-read the outfit pick, re-sync the notification plan or switch the language.
  claimSettingsChanges(window, {
    outfitOverride() {
      readOutfitOverride(storage, report)
        .then((saved) => {
          outfitOverride = saved;
          tick();
        })
        .catch(report);
    },
    notificationPrefs() {
      planSyncedAt = Number.NEGATIVE_INFINITY;
      tick();
    },
    language() {
      language.apply().catch(report);
    },
  });
  const wardrobe = createWardrobe(shell.overlay, {
    current: () => wardrobeChoice(outfitOverride),
    onPick(choice) {
      outfitOverride =
        choice === 'auto' || !scene ? null : { outfit: choice, until: scene.end.toISOString() };
      storage.setSetting('outfitOverride', outfitOverride).catch(report);
      tick();
    },
  });
  addToolbarButton(shell.toolbar, {
    testId: TEST_IDS.wardrobeButton,
    label: () => t('wardrobe'),
    icon: 'wardrobe',
    tone: 'pink',
    onClick: () => wardrobe.open(),
  });
  const settings = mountSettings(shell.overlay, { platform, clock });
  addToolbarButton(shell.toolbar, {
    testId: TEST_IDS.settingsButton,
    label: () => t('settings'),
    icon: 'settings',
    tone: 'lavender',
    onClick: () => settings.open(),
  });

  // 8. Run: tick every second while visible; re-check at once on clock jumps and when shown again.
  let timer: number | undefined;
  const setPaused = (paused: boolean): void => {
    sceneView.setPaused(paused);
    character.setPaused(paused);
  };
  const resume = (): void => {
    setPaused(false);
    tick();
    timer ??= window.setInterval(tick, TICK_MS);
    runSleepDiary({ platform, clock }).catch(report);
  };
  const pause = (): void => {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
    bubble.clear();
    setPaused(true);
  };
  clock.onJump(() => {
    planSyncedAt = Number.NEGATIVE_INFINITY;
    tick();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else resume();
  });
  resume();
  if (document.hidden) pause();

  // 9. First run (Android) and the debug panel (web preview only, never in the Android build).
  if (platform.kind === 'android' && !(await storage.getSetting('onboardingDone'))) {
    runOnboarding(shell.overlay, { platform })
      .then(() => storage.setSetting('onboardingDone', true))
      .catch(report);
  }
  if (import.meta.env.VITE_TARGET !== 'android' && debug) {
    const { mountDebugPanel } = await import('./ui/debug');
    mountDebugPanel(shell.overlay, { clock, platform, seed });
  }
}

main().catch((error: unknown) => {
  console.error('Sleep Reminder failed to start.', error);
});

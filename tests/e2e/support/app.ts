/**
 * App helpers and the PROJECT §3 oracle for the e2e suite (owner: session 06).
 * Expected values are copied from docs/PROJECT.md, not from the implementation, so the suite checks
 * the product against its requirements; only ids and test hooks come from `src/contracts/`.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import type {
  LightingId,
  LocationId,
  OutfitId,
  PoseId,
  SceneId,
} from '../../../src/contracts/index.ts';
import { TEST_IDS } from '../../../src/contracts/index.ts';

/** Fixed install seed (`&seed=`) so daily random choices are reproducible (ARCHITECTURE §5.1). */
export const SEED = '0123456789abcdef0123456789abcdef';
/** The phone's time zone (PROJECT A1); no daylight saving time, so the offset is fixed. */
export const TIME_ZONE = 'Asia/Ho_Chi_Minh';
const UTC_OFFSET = '+07:00';
/** Reference local date used by most tests. */
export const DAY = '2026-12-04';

/** Local wall time `YYYY-MM-DDTHH:MM[:SS]` in {@link TIME_ZONE} as an instant. */
export function local(wallTime: string): Date {
  const withSeconds = wallTime.length === 16 ? `${wallTime}:00` : wallTime;
  return new Date(`${withSeconds}${UTC_OFFSET}`);
}

export interface AppOptions {
  /** `?debug=1`; on by default when `at` or `speed` is given. */
  debug?: boolean;
  /** `&at=YYYY-MM-DDTHH:MM` local time. */
  at?: string;
  /** `&speed=N`. */
  speed?: number;
  /** `&seed=<hex>`; defaults to {@link SEED} in debug mode, `null` leaves it out. */
  seed?: string | null;
}

/** Relative app URL with the debug parameters of ARCHITECTURE §5.1. */
export function appUrl(opts: AppOptions = {}): string {
  const debug = opts.debug ?? (opts.at !== undefined || opts.speed !== undefined);
  if (!debug) return './';
  const params = [['debug', '1']];
  if (opts.at !== undefined) params.push(['at', opts.at]);
  if (opts.speed !== undefined) params.push(['speed', String(opts.speed)]);
  const seed = opts.seed === undefined ? SEED : opts.seed;
  if (seed !== null) params.push(['seed', seed]);
  return `./?${params.map(([key, value]) => `${key}=${value}`).join('&')}`;
}

export const stage = (page: Page): Locator => page.getByTestId(TEST_IDS.stage);
export const character = (page: Page): Locator => page.getByTestId(TEST_IDS.character);
export const bubble = (page: Page): Locator => page.getByTestId(TEST_IDS.bubble);

/** Opens the app and waits until the first scene is on the stage. */
export async function openApp(page: Page, opts: AppOptions = {}): Promise<Locator> {
  await page.goto(appUrl(opts));
  const root = stage(page);
  // The first paint waits for IndexedDB and the painting; a shared machine can be busy.
  await expect(root).toHaveAttribute('data-scene', /.+/, { timeout: 15_000 });
  await expect(character(page)).toBeVisible({ timeout: 15_000 });
  return root;
}

export interface StageHooks {
  scene: string | null;
  location: string | null;
  lighting: string | null;
  pose: string | null;
  outfit: string | null;
}

/** The stage test hooks (ARCHITECTURE §5.1). */
export async function stageHooks(page: Page): Promise<StageHooks> {
  // Reads the DOM directly: no waiting when the stage is missing (an app that failed to start).
  return page.evaluate((testId) => {
    const element = document.querySelector(`[data-testid="${testId}"]`);
    const read = (name: string): string | null => element?.getAttribute(name) ?? null;
    return {
      scene: read('data-scene'),
      location: read('data-location'),
      lighting: read('data-lighting'),
      pose: read('data-pose'),
      outfit: read('data-outfit'),
    };
  }, TEST_IDS.stage);
}

/**
 * Waits until the stage is painted: every hook set, the painting (an image covering at least half of
 * the stage) loaded and fully opaque (it fades in only once decoded, which can finish well after the
 * load on a busy machine), the character showing a sprite, and no one-off transition running.
 */
export async function waitForPaintedStage(page: Page, timeout = 15_000): Promise<void> {
  await page.waitForFunction(
    ({ stageId, characterId }) => {
      const root = document.querySelector(`[data-testid="${stageId}"]`);
      const figure = document.querySelector(`[data-testid="${characterId}"]`);
      if (!root || !figure) return false;
      const hooks = ['data-scene', 'data-location', 'data-lighting', 'data-pose', 'data-outfit'];
      if (!hooks.every((name) => root.hasAttribute(name))) return false;
      const area = (node: Element): number => {
        const box = node.getBoundingClientRect();
        return box.width * box.height;
      };
      /** Opacity of `node` as painted: its own times every ancestor's up to the stage. */
      const opacity = (node: Element): number => {
        let value = 1;
        for (let at: Element | null = node; at && at !== root.parentElement; at = at.parentElement)
          value *= Number(getComputedStyle(at).opacity);
        return value;
      };
      const paintings = [...root.querySelectorAll('img')].filter(
        (img) => area(img) >= 0.5 * area(root),
      );
      if (paintings.length === 0 || paintings.some((img) => !img.complete || !img.naturalWidth))
        return false;
      if (!paintings.some((img) => opacity(img) > 0.99)) return false;
      if (![...figure.querySelectorAll('img, image')].some((sprite) => area(sprite) > 0))
        return false;
      return document
        .getAnimations()
        .every(
          (animation) =>
            animation.playState !== 'running' ||
            animation.effect?.getComputedTiming().iterations === Infinity,
        );
    },
    { stageId: TEST_IDS.stage, characterId: TEST_IDS.character },
    { timeout },
  );
}

/** Marks the current document; {@link expectSameDocument} fails after a reload or navigation. */
export async function markDocument(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as { __qaDocumentMark?: boolean }).__qaDocumentMark = true;
  });
}

export async function expectSameDocument(page: Page): Promise<void> {
  const marked = await page.evaluate(
    () => (window as unknown as { __qaDocumentMark?: boolean }).__qaDocumentMark === true,
  );
  expect(marked, 'the page was reloaded or navigated').toBe(true);
}

/** Verbatim owner lines (PROJECT §3, AC4.3). */
export const FIXED_LINES = {
  evening: 'có người thật kế bên ròi còn tìm tui chi pè',
  'night-chill': 'Đang giờ tự chill, cần gì kím người thiệc đi, nó gảnh tui thì hong',
  sleep: 'zzzzzz',
} as const satisfies Partial<Record<SceneId, string>>;

/** What PROJECT §3 allows for one scene. */
export interface SceneExpectation {
  locations: readonly LocationId[];
  lighting: readonly LightingId[];
  /** Pose and default outfit, given the location the app chose. */
  look(location: LocationId): { pose: PoseId; outfit: OutfitId };
}

const fixedLook = (pose: PoseId, outfit: OutfitId) => (): { pose: PoseId; outfit: OutfitId } => ({
  pose,
  outfit,
});

export const SCENES: Record<SceneId, SceneExpectation> = {
  sleep: { locations: ['bedroom'], lighting: ['dark'], look: fixedLook('lie-sleep', 'pajamas') },
  'wake-up': {
    locations: ['bedroom'],
    lighting: ['morning'],
    look: fixedLook('sleepy', 'pajamas'),
  },
  morning: {
    locations: ['street-morning'],
    lighting: ['morning', 'day'],
    look: fixedLook('stand', 'hoodie'),
  },
  lunch: {
    locations: ['office', 'cafe', 'kitchen'],
    lighting: ['day'],
    // Kitchen means the chef outfit and the cooking idle (AC1.4).
    look: (location) =>
      location === 'kitchen'
        ? { pose: 'cook', outfit: 'chef' }
        : { pose: 'stand', outfit: 'casual-jacket' },
  },
  afternoon: {
    locations: ['office', 'cafe'],
    lighting: ['day'],
    look: fixedLook('stand', 'casual-jacket'),
  },
  evening: {
    locations: ['night-food-street'],
    lighting: ['night'],
    look: fixedLook('stand', 'casual-jacket'),
  },
  'night-chill': {
    locations: ['bedroom'],
    lighting: ['night-lamp'],
    look: fixedLook('sit-laptop', 'pajamas'),
  },
};

/** Asserts that the stage hooks show `scene` with a look PROJECT §3 allows. */
export async function expectScene(page: Page, scene: SceneId): Promise<StageHooks> {
  // Every check uses one snapshot of the hooks: at debug speed the scene can change between reads.
  let hooks = await stageHooks(page);
  await expect
    .poll(async () => (hooks = await stageHooks(page)).scene, {
      message: `scene ${scene}`,
      timeout: 10_000,
    })
    .toBe(scene);
  const expected = SCENES[scene];
  const location = hooks.location as LocationId;
  expect(expected.locations, `location of ${scene}`).toContain(location);
  expect(expected.lighting, `lighting of ${scene}`).toContain(hooks.lighting);
  const look = expected.look(location);
  expect(hooks.pose, `pose of ${scene} at ${location}`).toBe(look.pose);
  expect(hooks.outfit, `default outfit of ${scene} at ${location}`).toBe(look.outfit);
  return hooks;
}

/** Every scene with a representative local time inside it (PROJECT §3). */
export const SCENE_TIMES: readonly { time: string; scene: SceneId }[] = [
  { time: '02:00', scene: 'sleep' },
  { time: '08:10', scene: 'wake-up' },
  { time: '09:30', scene: 'morning' },
  { time: '12:00', scene: 'lunch' },
  { time: '15:00', scene: 'afternoon' },
  { time: '19:30', scene: 'evening' },
  { time: '22:30', scene: 'night-chill' },
  // 00:00–00:20 extends night-chill (ADR-011).
  { time: '00:10', scene: 'night-chill' },
];

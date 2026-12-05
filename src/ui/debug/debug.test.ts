import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Platform, SleepLogEntry, TimeTravelClock } from '../../contracts';
import { PLAN_DAYS, SCENE_IDS } from '../../contracts';
import { MESSAGES } from '../../content';
import { buildPlan, createClock, resolveScene } from '../../core';
import { runSleepDiary } from '../../platform';
import { runOnboarding } from '../onboarding';
import type { DebugEnv } from '.';
import { createDebugPanel, mountDebugPanel } from '.';
import { SLEEP_PRESETS, presetEvents } from './presets';

vi.mock('../../platform', () => ({
  runSleepDiary: vi.fn(() => Promise.resolve({ added: 1 })),
}));
vi.mock('../onboarding', () => ({
  runOnboarding: vi.fn(() => Promise.resolve()),
}));

const SEED = '0123456789abcdef0123456789abcdef';
const ALL_ON = { morning: true, lunch: true, afternoon: true };
const on = (day: number, hours: number, minutes: number, seconds = 0): Date =>
  new Date(2026, 11, day, hours, minutes, seconds);
const ENTRY: SleepLogEntry = {
  night: '2026-12-03',
  at: '2026-12-03T23:10:00+07:00',
  value: 'khò khò',
  source: 'usage-events',
  createdAt: '2026-12-04T09:00:00.000Z',
};

function fakePlatform() {
  const storage = {
    getSetting: vi.fn(() => Promise.resolve(undefined)),
    setSetting: vi.fn(() => Promise.resolve()),
    addSleepEntryIfAbsent: vi.fn(() => Promise.resolve(true)),
    listSleepEntries: vi.fn(() => Promise.resolve([ENTRY])),
    clearSleepEntries: vi.fn(() => Promise.resolve()),
    addSleepCandidate: vi.fn(() => Promise.resolve()),
    takeSleepCandidates: vi.fn(() => Promise.resolve([])),
    clearAll: vi.fn(() => Promise.resolve()),
  };
  const notifier = {
    kind: 'web' as const,
    permission: vi.fn(() => Promise.resolve('prompt' as const)),
    requestPermission: vi.fn(() => Promise.resolve('granted' as const)),
    exactAlarms: vi.fn(() => Promise.resolve('not-needed' as const)),
    sync: vi.fn(() => Promise.resolve({ scheduled: 0, cancelled: 0 })),
    showNow: vi.fn(() => Promise.resolve()),
  };
  const screenEvents = {
    status: vi.fn(() => Promise.resolve({ supported: true, granted: true })),
    openSettings: vi.fn(() => Promise.resolve()),
    query: vi.fn(() => Promise.resolve([])),
    consumeForegroundScreenOffs: vi.fn(() => Promise.resolve([])),
    inject: vi.fn(),
    clear: vi.fn(),
  };
  const platform: Platform = {
    kind: 'web',
    storage,
    notifier,
    screenEvents,
    haptics: vi.fn(),
  };
  return { platform, storage, notifier, screenEvents };
}

function fakeEnv() {
  const values = new Map<string, string>();
  const reload = vi.fn();
  const copy = vi.fn(() => Promise.resolve());
  const clear = vi.fn(() => values.clear());
  const env: DebugEnv = {
    reload,
    href: () => 'http://127.0.0.1:4173/?debug=1&at=2026-12-04T09:00#top',
    copy,
    session: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        values.set(key, value);
      },
      clear,
    },
  };
  return { env, values, reload, copy, clear };
}

describe('debug panel', () => {
  let host: HTMLElement;
  let clock: TimeTravelClock;
  let fakes: ReturnType<typeof fakePlatform>;
  let browser: ReturnType<typeof fakeEnv>;
  let unmount: () => void;

  /** Mounts the panel open on `tab`. */
  const mount = (tab = 'time'): void => {
    browser.values.set('sr:debug-panel', JSON.stringify({ open: true, tab }));
    unmount = createDebugPanel(host, { clock, platform: fakes.platform, seed: SEED }, browser.env);
  };
  const click = (selector: string): void => {
    const node = host.querySelector<HTMLElement>(selector);
    if (!node) throw new Error(`Missing ${selector}`);
    node.click();
  };
  const text = (testId: string): string =>
    host.querySelector(`[data-testid="${testId}"]`)?.textContent ?? '';
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(on(4, 9, 0));
    document.body.replaceChildren();
    host = document.createElement('div');
    document.body.append(host);
    clock = createClock();
    fakes = fakePlatform();
    browser = fakeEnv();
    unmount = () => undefined;
  });
  afterEach(() => {
    unmount();
    vi.useRealTimers();
  });

  it('mounts collapsed, shows the virtual time and speed, and unmounts cleanly', () => {
    unmount = mountDebugPanel(host, { clock, platform: fakes.platform, seed: SEED });
    const panel = host.querySelector<HTMLDetailsElement>('[data-testid="debug-panel"]');
    expect(panel?.open).toBe(false);
    expect(text('debug-now')).toBe('Fri 04 Dec 2026 · 09:00:00');
    clock.travel(on(24, 21, 15));
    clock.setSpeed(60);
    expect(text('debug-now')).toBe('Thu 24 Dec 2026 · 21:15:00');
    expect(text('debug-speed')).toBe('×60');
    unmount();
    expect(host.querySelector('[data-testid="debug-panel"]')).toBeNull();
    expect(() => clock.travel(on(4, 9, 0))).not.toThrow();
  });

  it('jumps to every scene of the current date', () => {
    mount();
    for (const scene of SCENE_IDS) {
      click(`[data-scene="${scene}"]`);
      const state = resolveScene(clock.now(), SEED);
      expect(state.scene).toBe(scene);
      expect(state.dayKey).toBe('2026-12-04');
      expect(host.querySelector(`[data-scene="${scene}"]`)?.getAttribute('aria-pressed')).toBe(
        'true',
      );
    }
    expect(text('debug-scene')).toMatch(/^🌙 Night · bedroom · night-lamp · sit-laptop · pajamas$/);
  });

  it('jumps forward to the next kitchen, office and café lunch', () => {
    mount();
    click('[data-lunch="kitchen"]');
    expect(clock.now()).toEqual(on(8, 11, 10));
    expect(resolveScene(clock.now(), SEED)).toMatchObject({ location: 'kitchen', pose: 'cook' });
    expect(text('debug-places')).toBe('Lunch 🍳 kitchen → afternoon 🏢 office');
    click('[data-lunch="office"]');
    expect(clock.now()).toEqual(on(10, 11, 10));
    click('[data-lunch="office"]');
    expect(clock.now()).toEqual(on(10, 11, 10));
    expect(text('debug-time-status')).toMatch(/already/);
    click('[data-lunch="cafe"]');
    expect(clock.now().getTime()).toBeGreaterThan(on(10, 11, 10).getTime());
    expect(resolveScene(clock.now(), SEED)).toMatchObject({ scene: 'lunch', location: 'cafe' });
  });

  it('travels to a typed date and time and refuses an invalid one', () => {
    mount();
    const input = host.querySelector<HTMLInputElement>('[data-testid="debug-datetime"]')!;
    expect(input.value).toBe('2026-12-04T09:00');
    input.value = '2026-12-24T21:15';
    input.form?.requestSubmit();
    expect(clock.now()).toEqual(on(24, 21, 15));
    input.value = '';
    input.form?.requestSubmit();
    expect(clock.now()).toEqual(on(24, 21, 15));
    expect(text('debug-time-status')).toMatch(/valid/);
  });

  it('changes the speed, returns to now and jumps just before the next scene change', () => {
    mount();
    click('[data-speed="600"]');
    expect(clock.state().speed).toBe(600);
    expect(host.querySelector('[data-speed="600"]')?.getAttribute('aria-pressed')).toBe('true');
    click('[data-speed="1"]');
    click('[data-scene="evening"]');
    click('[data-action="next-scene"]');
    expect(clock.now()).toEqual(on(4, 20, 59, 50));
    click('[data-action="now"]');
    expect(clock.state()).toEqual({ offsetMs: 0, speed: 1 });
  });

  it('jumps 5 s before the next notification at ×1', async () => {
    mount();
    clock.setSpeed(600);
    click('[data-action="next-notification"]');
    await settle();
    expect(clock.now()).toEqual(on(4, 10, 59, 55));
    expect(clock.state().speed).toBe(1);
  });

  it(`lists the ${PLAN_DAYS}-day plan and sends any item or today’s message`, async () => {
    mount('plan');
    const rows = host.querySelectorAll<HTMLButtonElement>('.sr-debug__item');
    expect(host.querySelectorAll('.sr-debug__day')).toHaveLength(PLAN_DAYS);
    expect(rows).toHaveLength(PLAN_DAYS * 4);
    expect(rows[0]?.dataset.id).toBe('202612041');
    expect(rows[0]?.hasAttribute('data-past')).toBe(true);
    expect(rows[1]?.hasAttribute('data-next')).toBe(true);

    rows[5]?.click();
    const plan = buildPlan(on(4, 0, 0), PLAN_DAYS, SEED, ALL_ON);
    expect(fakes.notifier.showNow).toHaveBeenLastCalledWith({
      title: plan[5]?.title,
      body: plan[5]?.body,
      category: plan[5]?.category,
    });
    click('[data-notify="lunch"]');
    expect(fakes.notifier.showNow).toHaveBeenLastCalledWith(
      expect.objectContaining({ category: 'lunch', body: plan[1]?.body }),
    );
    expect(MESSAGES.lunch).toContain(plan[1]?.body);
    await settle();
    expect(text('debug-plan-status')).toBe('Sent: 🍱 Lunch.');

    clock.travel(on(6, 12, 0));
    expect(host.querySelectorAll('.sr-debug__item')[0]?.getAttribute('data-id')).toBe('202612061');
  });

  it('marks switched-off categories in the plan', async () => {
    fakes.storage.getSetting.mockImplementation((() =>
      Promise.resolve({
        morning: true,
        lunch: false,
        afternoon: true,
      })) as unknown as () => Promise<undefined>);
    mount('plan');
    await settle();
    const lunchRow = host.querySelector('[data-id="202612042"]');
    expect(lunchRow?.hasAttribute('data-off')).toBe(true);
    expect(host.querySelector('[data-id="202612041"]')?.hasAttribute('data-off')).toBe(false);
  });

  it('injects a sleep-diary preset for the last night and runs the diary', async () => {
    mount('diary');
    const preset = SLEEP_PRESETS[0]!;
    click(`[data-preset="${preset.id}"]`);
    await settle();
    expect(fakes.screenEvents.clear).toHaveBeenCalled();
    expect(fakes.storage.clearSleepEntries).toHaveBeenCalled();
    expect(fakes.screenEvents.inject).toHaveBeenCalledWith(presetEvents(preset, '2026-12-03'));
    expect(vi.mocked(runSleepDiary)).toHaveBeenCalledWith({ platform: fakes.platform, clock });
    expect(text('debug-diary-status')).toMatch(/Expected 23:10; the diary added 1/);
    expect(text('debug-diary-entries')).toBe(
      '2026-12-03 → 2026-12-03 23:10 · khò khò · usage-events',
    );
    expect(text('debug-diary-night')).toBe('Night of Thu 03 Dec, 18:00 → 08:00');

    vi.mocked(runSleepDiary).mockClear();
    click('[data-action="run-diary"]');
    await settle();
    expect(vi.mocked(runSleepDiary)).toHaveBeenCalledTimes(1);
  });

  it('shows the seed, a link to this moment and the onboarding', async () => {
    mount('app');
    expect(host.querySelector<HTMLInputElement>('[data-testid="debug-seed"]')?.value).toBe(SEED);
    clock.setSpeed(60);
    expect(host.querySelector<HTMLInputElement>('[data-testid="debug-link"]')?.value).toBe(
      `http://127.0.0.1:4173/?debug=1&at=2026-12-04T09:00&seed=${SEED}&speed=60`,
    );
    click('[data-action="copy-link"]');
    expect(browser.copy).toHaveBeenCalledWith(
      expect.stringContaining('debug=1&at=2026-12-04T09:00'),
    );
    click('[data-action="onboarding"]');
    await settle();
    expect(vi.mocked(runOnboarding)).toHaveBeenCalledWith(host, { platform: fakes.platform });
    expect(host.querySelector<HTMLDetailsElement>('[data-testid="debug-panel"]')?.open).toBe(false);
  });

  it('resets local data only after a second tap', async () => {
    mount('app');
    click('[data-action="reset"]');
    await settle();
    expect(fakes.storage.clearAll).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5000);
    click('[data-action="reset"]');
    await settle();
    expect(fakes.storage.clearAll).not.toHaveBeenCalled();
    click('[data-action="reset"]');
    await settle();
    expect(fakes.storage.clearAll).toHaveBeenCalledTimes(1);
    expect(fakes.screenEvents.clear).toHaveBeenCalled();
    expect(browser.clear).toHaveBeenCalled();
    expect(browser.reload).toHaveBeenCalledTimes(1);
  });

  it('remembers whether it was open and which tab was shown', () => {
    mount('diary');
    click('[data-tab="plan"]');
    unmount();
    expect(JSON.parse(browser.values.get('sr:debug-panel') ?? '{}')).toEqual({
      open: true,
      tab: 'plan',
    });
    unmount = createDebugPanel(host, { clock, platform: fakes.platform, seed: SEED }, browser.env);
    expect(host.querySelector('[data-tab="plan"]')?.getAttribute('aria-selected')).toBe('true');
    expect(host.querySelector<HTMLElement>('[data-panel="plan"]')?.hidden).toBe(false);
    expect(host.querySelector<HTMLElement>('[data-panel="time"]')?.hidden).toBe(true);
  });
});

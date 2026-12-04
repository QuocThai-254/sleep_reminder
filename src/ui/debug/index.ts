/**
 * Debug panel (T15). Web preview only (`?debug=1`); main.ts never loads it in the Android build.
 * Time travel with clock speeds and jumps to every scene and lunch place, the 30-day notification plan
 * with test notifications, synthetic screen events for the sleep diary, the onboarding preview and a data
 * reset (PROJECT AC8.2). main.ts saves the clock state on every jump, so time travel survives a reload.
 */
import type {
  DayKey,
  NotificationCategory,
  NotificationPrefs,
  NotificationSlot,
  Platform,
  PlannedNotification,
  SceneId,
  TimeTravelClock,
} from '../../contracts';
import { NOTIFICATION_CATEGORIES, PLAN_DAYS, SCENE_IDS, TEST_IDS } from '../../contracts';
import type { LunchLocation } from '../../core';
import {
  LUNCH_LOCATIONS,
  afternoonLocationOf,
  atLocal,
  buildPlan,
  dayKeyOf,
  formatClockTime,
  formatLocalDateTime,
  lunchLocationOf,
  nextLunchAt,
  parseLocalDateTime,
  resolveScene,
  sceneTimeOn,
  startOfLocalDay,
} from '../../core';
import { runSleepDiary } from '../../platform';
import { runOnboarding } from '../onboarding';
import type { SleepPreset } from './presets';
import { SLEEP_PRESETS, diaryNightFor, presetEvents } from './presets';
import './debug.css';

export interface DebugDeps {
  clock: TimeTravelClock;
  platform: Platform;
  seed: string;
}

/** Browser services the panel uses; unit tests pass fakes. */
export interface DebugEnv {
  /** Reloads the page (after a data reset). */
  reload(): void;
  /** URL of the current page. */
  href(): string;
  /** Copies text to the clipboard. */
  copy(text: string): Promise<void>;
  /** Session storage (panel state; cleared by the data reset), or `null` when unavailable. */
  session: Pick<Storage, 'getItem' | 'setItem' | 'clear'> | null;
}

interface Context extends DebugDeps {
  host: HTMLElement;
  env: DebugEnv;
  /** Collapses the panel. */
  collapse(): void;
}

interface Section {
  readonly element: HTMLElement;
  /** Every half second while visible and after every clock jump: cheap, live values. */
  update(now: Date): void;
  /** When the section is shown and after every clock jump while visible. */
  refresh?(now: Date): void;
  dispose?(): void;
}

const TABS = ['time', 'plan', 'diary', 'app'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABELS: Record<Tab, string> = { time: 'Time', plan: 'Plan', diary: 'Diary', app: 'App' };

const SPEEDS = [1, 60, 600] as const;
/** Scene jumps land this many minutes after the scene start. */
const SCENE_JUMP_MINUTES = 10;
const STATE_KEY = 'sr:debug-panel';
const RESET_CONFIRM_MS = 4000;
const ALL_ON = Object.fromEntries(
  NOTIFICATION_CATEGORIES.map((category) => [category, true]),
) as NotificationPrefs;

const SCENE_LABELS: Record<SceneId, string> = {
  sleep: '😴 Sleep',
  'wake-up': '🥱 Wake-up',
  morning: '🌤️ Morning',
  lunch: '🍱 Lunch',
  afternoon: '💼 Afternoon',
  evening: '🍢 Evening',
  'night-chill': '🌙 Night',
};
const PLACE_LABELS: Record<string, string> = {
  office: '🏢 office',
  cafe: '☕ café',
  kitchen: '🍳 kitchen',
};
const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  morning: '☀️ Morning',
  lunch: '🍱 Lunch',
  afternoon: '💌 Afternoon',
};
const CATEGORY_ICONS: Record<NotificationCategory, string> = {
  morning: '☀️',
  lunch: '🍱',
  afternoon: '💌',
};
/** The slot whose text "send now" uses for each category. */
const SEND_SLOTS: Record<NotificationCategory, NotificationSlot> = {
  morning: 1,
  lunch: 2,
  afternoon: 3,
};
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const pad2 = (n: number): string => String(n).padStart(2, '0');
const dayLabel = (d: Date): string =>
  `${WEEKDAYS[d.getDay()] ?? ''} ${pad2(d.getDate())} ${MONTHS[d.getMonth()] ?? ''}`;
const dayLabelOf = (key: DayKey): string => dayLabel(atLocal(key, 12 * 60));
const nowLabel = (d: Date): string =>
  `${dayLabel(d)} ${d.getFullYear()} · ${formatClockTime(d)}:${pad2(d.getSeconds())}`;
const placeLabel = (place: string): string => PLACE_LABELS[place] ?? place;
const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

type Child = Node | string;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (name === 'class') node.className = value;
    else node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

function chip(
  label: string,
  onClick: () => void,
  attrs: Record<string, string> = {},
): HTMLButtonElement {
  const node = el('button', { type: 'button', class: 'sr-debug__chip', ...attrs }, label);
  node.addEventListener('click', onClick);
  return node;
}

const heading = (text: string): HTMLElement => el('h3', { class: 'sr-debug__label' }, text);
const row = (...children: Child[]): HTMLElement =>
  el('div', { class: 'sr-debug__chips' }, ...children);
const statusLine = (testId: string): HTMLElement =>
  el('p', { class: 'sr-debug__status', role: 'status', 'data-testid': testId });

function setText(node: Node, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

// ------------------------------------------------------------------------------------------- time

function timeSection(ctx: Context): Section {
  const { clock, seed } = ctx;
  const scene = el('p', { class: 'sr-debug__scene', 'data-testid': 'debug-scene' });
  const places = el('p', { class: 'sr-debug__muted', 'data-testid': 'debug-places' });
  const message = statusLine('debug-time-status');
  const input = el('input', {
    type: 'datetime-local',
    step: '60',
    'aria-label': 'Travel to a local date and time',
    'data-testid': 'debug-datetime',
  });
  const form = el(
    'form',
    { class: 'sr-debug__form' },
    input,
    el('button', { type: 'submit', class: 'sr-debug__chip sr-debug__chip--strong' }, 'Go'),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const to = parseLocalDateTime(input.value);
    if (!to) {
      setText(message, 'Pick a valid local date and time.');
      return;
    }
    setText(message, '');
    clock.travel(to);
  });

  const sceneChips = SCENE_IDS.map((id) =>
    chip(
      SCENE_LABELS[id],
      () => {
        setText(message, '');
        clock.travel(sceneTimeOn(dayKeyOf(clock.now()), id, SCENE_JUMP_MINUTES));
      },
      { 'data-scene': id },
    ),
  );

  const jumpToLunch = (place: LunchLocation): void => {
    const now = clock.now();
    const start = nextLunchAt(seed, now, place);
    if (!start) {
      setText(message, `No ${placeLabel(place)} lunch within a year.`);
      return;
    }
    const { end } = resolveScene(start, seed);
    if (now.getTime() >= start.getTime() && now.getTime() < end.getTime()) {
      setText(message, `This is already a ${placeLabel(place)} lunch.`);
      return;
    }
    setText(message, `Next ${placeLabel(place)} lunch: ${dayLabel(start)}.`);
    clock.travel(new Date(start.getTime() + SCENE_JUMP_MINUTES * 60_000));
  };
  const lunchChips = LUNCH_LOCATIONS.map((place) =>
    chip(placeLabel(place), () => jumpToLunch(place), { 'data-lunch': place }),
  );

  const nextScene = chip(
    '⏭ Next scene −10 s',
    () => {
      setText(message, '');
      clock.travel(new Date(resolveScene(clock.now(), seed).end.getTime() - 10_000));
    },
    { 'data-action': 'next-scene' },
  );
  const nextNotification = chip(
    '🔔 Next notification −5 s',
    () => {
      void (async () => {
        const prefs = (await ctx.platform.storage.getSetting('notificationPrefs')) ?? ALL_ON;
        const now = clock.now();
        const next = buildPlan(now, 2, seed, prefs).find((n) => n.at.getTime() > now.getTime());
        if (!next) {
          setText(message, 'Every notification category is switched off.');
          return;
        }
        // The web notifier checks once per tick; ×1 makes sure the toast shows.
        clock.setSpeed(1);
        clock.travel(new Date(next.at.getTime() - 5000));
        setText(message, `${CATEGORY_LABELS[next.category]} at ${formatClockTime(next.at)} (×1).`);
      })().catch((error: unknown) => setText(message, `Failed: ${errorText(error)}`));
    },
    { 'data-action': 'next-notification' },
  );

  const speedChips = SPEEDS.map((speed) =>
    chip(`×${speed}`, () => clock.setSpeed(speed), { 'data-speed': String(speed) }),
  );
  const nowChip = chip('⟲ Now', () => clock.reset(), { 'data-action': 'now' });

  const element = el(
    'section',
    { class: 'sr-debug__section', role: 'tabpanel', 'data-panel': 'time' },
    scene,
    places,
    heading('Travel'),
    form,
    heading('Scenes today'),
    row(...sceneChips),
    heading('Next lunch at'),
    row(...lunchChips),
    heading('Watch a change'),
    row(nextScene, nextNotification),
    heading('Speed'),
    row(...speedChips, nowChip),
    message,
  );

  return {
    element,
    update(now) {
      const state = resolveScene(now, seed);
      setText(
        scene,
        `${SCENE_LABELS[state.scene]} · ${state.location} · ${state.lighting} · ${state.pose} · ${state.defaultOutfit}`,
      );
      setText(
        places,
        `Lunch ${placeLabel(lunchLocationOf(seed, state.dayKey))} → afternoon ${placeLabel(
          afternoonLocationOf(seed, state.dayKey),
        )}`,
      );
      for (const node of sceneChips) {
        node.setAttribute('aria-pressed', String(node.dataset.scene === state.scene));
      }
      const { speed } = clock.state();
      for (const node of speedChips) {
        node.setAttribute('aria-pressed', String(Number(node.dataset.speed) === speed));
      }
    },
    refresh(now) {
      if (document.activeElement !== input) input.value = formatLocalDateTime(now);
    },
  };
}

// ------------------------------------------------------------------------------------------- plan

function planSection(ctx: Context): Section {
  const { clock, platform, seed } = ctx;
  const message = statusLine('debug-plan-status');
  const list = el('div', { class: 'sr-debug__plan', 'data-testid': 'debug-plan' });
  const totals = el('p', { class: 'sr-debug__muted' });
  let shownFrom: DayKey | null = null;
  let rows: { item: PlannedNotification; node: HTMLButtonElement }[] = [];
  let nextId: number | null = null;

  const show = (n: { title: string; body: string; category: NotificationCategory }): void => {
    platform.notifier
      .showNow(n)
      .then(() => setText(message, `Sent: ${CATEGORY_LABELS[n.category]}.`))
      .catch((error: unknown) => setText(message, `Failed: ${errorText(error)}`));
  };
  const sendChips = NOTIFICATION_CATEGORIES.map((category) =>
    chip(
      CATEGORY_LABELS[category],
      () => {
        const slot = SEND_SLOTS[category];
        const item = buildPlan(clock.now(), 1, seed, ALL_ON).find((n) => n.slot === slot);
        if (item) show({ title: item.title, body: item.body, category });
      },
      { 'data-notify': category },
    ),
  );

  const markOff = async (): Promise<void> => {
    const prefs = await platform.storage.getSetting('notificationPrefs');
    for (const { item, node } of rows) {
      node.toggleAttribute('data-off', prefs?.[item.category] === false);
    }
  };

  const render = (now: Date): void => {
    const today = dayKeyOf(now);
    if (shownFrom === today) return;
    shownFrom = today;
    nextId = null;
    const plan = buildPlan(startOfLocalDay(now), PLAN_DAYS, seed, ALL_ON);
    const children: HTMLElement[] = [];
    rows = [];
    let day: DayKey | null = null;
    for (const item of plan) {
      if (item.dayKey !== day) {
        day = item.dayKey;
        children.push(
          el(
            'p',
            { class: 'sr-debug__day' },
            `${dayLabelOf(day)} · ${placeLabel(lunchLocationOf(seed, day))} → ${placeLabel(
              afternoonLocationOf(seed, day),
            )}`,
          ),
        );
      }
      const node = el(
        'button',
        {
          type: 'button',
          class: 'sr-debug__item',
          'data-id': String(item.id),
          title: `${item.title}\n${item.body}`,
        },
        el('span', { class: 'sr-debug__time' }, formatClockTime(item.at)),
        el('span', { 'aria-hidden': 'true' }, CATEGORY_ICONS[item.category]),
        el('span', { class: 'sr-debug__text' }, item.body),
      );
      node.addEventListener('click', () =>
        show({ title: item.title, body: item.body, category: item.category }),
      );
      children.push(node);
      rows.push({ item, node });
    }
    list.replaceChildren(...children);
    const first = plan[0]?.id ?? 0;
    const last = plan.at(-1)?.id ?? 0;
    setText(totals, `${plan.length} notifications · ids ${first} … ${last} · tap one to send it`);
    markOff().catch((error: unknown) => setText(message, `Failed: ${errorText(error)}`));
  };

  const mark = (now: Date): void => {
    const time = now.getTime();
    const next = rows.find(({ item }) => item.at.getTime() > time)?.item.id ?? null;
    for (const { item, node } of rows) {
      node.toggleAttribute('data-past', item.at.getTime() <= time);
      if (next !== nextId) node.toggleAttribute('data-next', item.id === next);
    }
    nextId = next;
  };

  return {
    element: el(
      'section',
      { class: 'sr-debug__section', role: 'tabpanel', 'data-panel': 'plan' },
      heading("Send today's message now"),
      row(...sendChips),
      message,
      heading(`Plan: ${PLAN_DAYS} days from today`),
      totals,
      list,
    ),
    update(now) {
      render(now);
      mark(now);
    },
    refresh(now) {
      render(now);
      mark(now);
    },
  };
}

// ------------------------------------------------------------------------------------------ diary

function diarySection(ctx: Context): Section {
  const { clock, platform } = ctx;
  const night = el('p', { class: 'sr-debug__muted', 'data-testid': 'debug-diary-night' });
  const message = statusLine('debug-diary-status');
  const entries = el('ol', { class: 'sr-debug__entries', 'data-testid': 'debug-diary-entries' });
  let busy = false;

  const renderEntries = async (): Promise<void> => {
    const list = await platform.storage.listSleepEntries();
    entries.replaceChildren(
      ...(list.length > 0
        ? list.map((entry) =>
            el(
              'li',
              {},
              `${entry.night} → ${entry.at.slice(0, 16).replace('T', ' ')} · ${entry.value} · ${entry.source}`,
            ),
          )
        : [el('li', { class: 'sr-debug__muted' }, 'No diary entries.')]),
    );
  };

  const run = (task: () => Promise<string>): void => {
    if (busy) return;
    busy = true;
    task()
      .then((text) => setText(message, text))
      .catch((error: unknown) => setText(message, `Failed: ${errorText(error)}`))
      .finally(() => {
        busy = false;
        renderEntries().catch((error: unknown) => setText(message, `Failed: ${errorText(error)}`));
      });
  };

  const applyPreset = async (preset: SleepPreset): Promise<string> => {
    const { screenEvents, storage } = platform;
    if (!screenEvents.inject) return 'Synthetic events exist only in the web preview.';
    const key = diaryNightFor(clock.now());
    const events = presetEvents(preset, key);
    screenEvents.clear?.();
    await storage.clearSleepEntries();
    screenEvents.inject(events);
    const { added } = await runSleepDiary({ platform, clock });
    return `${preset.label}: ${events.length} events for the night of ${dayLabelOf(key)}. Expected ${
      preset.expected ?? 'nothing'
    }; the diary added ${added}.`;
  };

  const presets = SLEEP_PRESETS.map((preset) => {
    const node = el(
      'button',
      { type: 'button', class: 'sr-debug__preset', 'data-preset': preset.id },
      el('span', {}, preset.label),
      el('small', {}, `→ ${preset.expected ?? 'nothing'}`),
    );
    node.addEventListener('click', () => run(() => applyPreset(preset)));
    return node;
  });

  const runChip = chip(
    '▶ Run diary now',
    () =>
      run(async () => {
        const { added } = await runSleepDiary({ platform, clock });
        return `The sleep diary ran and added ${added}.`;
      }),
    { 'data-action': 'run-diary' },
  );
  const clearEvents = chip(
    'Clear events',
    () =>
      run(() => {
        platform.screenEvents.clear?.();
        return Promise.resolve('Synthetic events cleared.');
      }),
    { 'data-action': 'clear-events' },
  );
  const clearDiary = chip(
    'Clear diary',
    () =>
      run(async () => {
        await platform.storage.clearSleepEntries();
        return 'Diary entries cleared.';
      }),
    { 'data-action': 'clear-diary' },
  );

  const updateNight = (now: Date): void =>
    setText(night, `Night of ${dayLabelOf(diaryNightFor(now))}, 18:00 → 08:00`);

  return {
    element: el(
      'section',
      { class: 'sr-debug__section', role: 'tabpanel', 'data-panel': 'diary' },
      night,
      el(
        'p',
        { class: 'sr-debug__hint' },
        'A preset replaces the synthetic events and the diary, then runs the diary.',
      ),
      el('div', { class: 'sr-debug__presets' }, ...presets),
      row(runChip, clearEvents, clearDiary),
      message,
      heading('Diary'),
      entries,
    ),
    update: updateNight,
    refresh(now) {
      updateNight(now);
      renderEntries().catch((error: unknown) => setText(message, `Failed: ${errorText(error)}`));
    },
  };
}

// -------------------------------------------------------------------------------------------- app

function appSection(ctx: Context): Section {
  const { clock, platform, seed, env } = ctx;
  const message = statusLine('debug-app-status');
  const seedInput = el('input', {
    readonly: '',
    value: seed,
    'aria-label': 'Seed',
    'data-testid': 'debug-seed',
  });
  const permission = el('span', { class: 'sr-debug__muted' });
  const link = el('input', {
    readonly: '',
    'aria-label': 'Link to this moment',
    'data-testid': 'debug-link',
  });
  let resetTimer: number | undefined;

  const shareLink = (now: Date): string => {
    const base = env.href().split(/[?#]/)[0] ?? '';
    const { speed } = clock.state();
    const speedPart = speed === 1 ? '' : `&speed=${speed}`;
    return `${base}?debug=1&at=${formatLocalDateTime(now)}&seed=${seed}${speedPart}`;
  };
  const checkPermission = (): void => {
    platform.notifier
      .permission()
      .then((state) => setText(permission, `Notifications: ${state}`))
      .catch((error: unknown) => setText(message, `Failed: ${errorText(error)}`));
  };

  const allow = chip(
    'Allow',
    () => {
      platform.notifier
        .requestPermission()
        .then((state) => setText(permission, `Notifications: ${state}`))
        .catch((error: unknown) => setText(message, `Failed: ${errorText(error)}`));
    },
    { 'data-action': 'allow-notifications' },
  );
  const copy = chip(
    'Copy',
    () => {
      link.select();
      env
        .copy(link.value)
        .then(() => setText(message, 'Link copied.'))
        .catch(() => setText(message, 'Copy failed: select the link and copy it by hand.'));
    },
    { 'data-action': 'copy-link' },
  );
  const onboarding = chip(
    '👋 Show onboarding',
    () => {
      ctx.collapse();
      runOnboarding(ctx.host, { platform })
        .then(() => setText(message, 'Onboarding finished.'))
        .catch((error: unknown) => setText(message, `Failed: ${errorText(error)}`));
    },
    { 'data-action': 'onboarding' },
  );

  const reset = el(
    'button',
    { type: 'button', class: 'sr-debug__chip sr-debug__chip--danger', 'data-action': 'reset' },
    'Reset local data',
  );
  const disarm = (): void => {
    window.clearTimeout(resetTimer);
    resetTimer = undefined;
    reset.removeAttribute('data-armed');
    reset.textContent = 'Reset local data';
  };
  reset.addEventListener('click', () => {
    if (resetTimer === undefined) {
      reset.setAttribute('data-armed', '');
      reset.textContent = 'Tap again to erase everything';
      resetTimer = window.setTimeout(disarm, RESET_CONFIRM_MS);
      return;
    }
    disarm();
    platform.storage
      .clearAll()
      .then(() => {
        platform.screenEvents.clear?.();
        env.session?.clear();
        env.reload();
      })
      .catch((error: unknown) => setText(message, `Failed: ${errorText(error)}`));
  });

  return {
    element: el(
      'section',
      { class: 'sr-debug__section', role: 'tabpanel', 'data-panel': 'app' },
      heading('Seed'),
      el('div', { class: 'sr-debug__form' }, seedInput),
      heading('Link to this moment'),
      el('div', { class: 'sr-debug__form' }, link, copy),
      heading(`Platform: ${platform.kind}`),
      row(permission, allow),
      row(onboarding),
      heading('Danger zone'),
      row(reset),
      message,
    ),
    update(now) {
      if (document.activeElement !== link) link.value = shareLink(now);
    },
    refresh(now) {
      if (document.activeElement !== link) link.value = shareLink(now);
      checkPermission();
    },
    dispose: disarm,
  };
}

// ------------------------------------------------------------------------------------------ panel

interface PanelState {
  open: boolean;
  tab: Tab;
}

function readPanelState(env: DebugEnv): PanelState {
  try {
    const parsed = JSON.parse(env.session?.getItem(STATE_KEY) ?? 'null') as Partial<PanelState>;
    const tab = TABS.find((t) => t === parsed.tab) ?? 'time';
    return { open: parsed.open === true, tab };
  } catch {
    return { open: false, tab: 'time' };
  }
}

const browserEnv = (): DebugEnv => ({
  reload: () => window.location.reload(),
  href: () => window.location.href,
  copy: (text) => navigator.clipboard.writeText(text),
  session: (() => {
    try {
      return window.sessionStorage;
    } catch {
      return null;
    }
  })(),
});

/** Mounts the panel into `host` with injectable browser services; returns the unmount function. */
export function createDebugPanel(
  host: HTMLElement,
  deps: DebugDeps,
  env: DebugEnv = browserEnv(),
): () => void {
  const { clock } = deps;
  const saved = readPanelState(env);
  const root = el('details', { class: 'sr-debug', 'data-testid': TEST_IDS.debugPanel });
  const ctx: Context = {
    ...deps,
    host,
    env,
    collapse: () => {
      root.open = false;
    },
  };

  const nowText = el('span', { class: 'sr-debug__now', 'data-testid': 'debug-now' });
  const speedText = el('span', { class: 'sr-debug__speed', 'data-testid': 'debug-speed' });
  const summary = el(
    'summary',
    { class: 'sr-debug__summary', title: 'Debug tools' },
    el('span', { class: 'sr-debug__badge', 'aria-hidden': 'true' }, '🛠'),
    nowText,
    speedText,
  );

  const sections: Record<Tab, Section> = {
    time: timeSection(ctx),
    plan: planSection(ctx),
    diary: diarySection(ctx),
    app: appSection(ctx),
  };
  const tabButtons = TABS.map((tab) => {
    const node = el(
      'button',
      { type: 'button', role: 'tab', class: 'sr-debug__tab', 'data-tab': tab },
      TAB_LABELS[tab],
    );
    node.addEventListener('click', () => select(tab));
    return node;
  });
  const card = el(
    'div',
    { class: 'sr-debug__card' },
    el('div', { class: 'sr-debug__tabs', role: 'tablist' }, ...tabButtons),
    el('div', { class: 'sr-debug__body' }, ...TABS.map((tab) => sections[tab].element)),
  );
  root.append(summary, card);
  host.append(root);

  let active: Tab = saved.tab;
  const save = (): void => {
    try {
      env.session?.setItem(STATE_KEY, JSON.stringify({ open: root.open, tab: active }));
    } catch {
      // Storage can be unavailable (private mode); the panel then simply starts collapsed.
    }
  };
  const tick = (): void => {
    const now = clock.now();
    setText(nowText, nowLabel(now));
    const { speed } = clock.state();
    setText(speedText, `×${speed}`);
    speedText.toggleAttribute('data-fast', speed !== 1);
    if (root.open) sections[active].update(now);
  };
  const refresh = (): void => {
    if (root.open) sections[active].refresh?.(clock.now());
    tick();
  };
  function select(tab: Tab): void {
    active = tab;
    for (const node of tabButtons) {
      node.setAttribute('aria-selected', String(node.dataset.tab === tab));
    }
    for (const name of TABS) sections[name].element.hidden = name !== tab;
    save();
    refresh();
  }

  root.open = saved.open;
  root.addEventListener('toggle', () => {
    save();
    refresh();
  });
  select(active);
  const timer = window.setInterval(tick, 500);
  const unsubscribe = clock.onJump(refresh);

  return () => {
    window.clearInterval(timer);
    unsubscribe();
    for (const section of Object.values(sections)) section.dispose?.();
    root.remove();
  };
}

/** `mountDebugPanel(host, deps)` (contract): the panel with the real browser services. */
export function mountDebugPanel(host: HTMLElement, deps: DebugDeps): () => void {
  return createDebugPanel(host, deps);
}

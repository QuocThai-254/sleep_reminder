/**
 * Settings sheet (session 05; PROJECT AC2.8, AC10.2): the UI language, reminder switches, notification
 * status and a test notification, the sleep diary (usage access and viewer), outfit reset, about and
 * version. The chrome follows the UI language (strings.ts); the language picker names each language in
 * itself, so it reads the same in both.
 */
import { version } from '../../../package.json';
import type {
  Clock,
  Locale,
  NotificationCategory,
  NotificationPrefs,
  PermissionState,
  Platform,
  SettingKey,
  SettingsChangedEventDetail,
} from '../../contracts';
import {
  LANGUAGE_SETTING,
  LOCALES,
  NOTIFICATION_CATEGORIES,
  PLAN_DAYS,
  SETTINGS_CHANGED_EVENT,
  TEST_IDS,
} from '../../contracts';
import { MESSAGES, NOTIFICATION_TITLES } from '../../content';
import { buildPlan } from '../../core';
import { followLocale, getLocale, setLocale } from '../../i18n';
import { mountDiary } from '../diary';
import { createSheet } from '../shell';
import { t } from './strings';
import './settings.css';

/** A string of this sheet, written in the UI language by `paint`. */
type Text = keyof typeof t.catalogs.en;

/** Heading and names of the language picker: the same in both languages (not catalog entries). */
const LANGUAGE_HEADING = 'Language · Ngôn ngữ';
const LANGUAGE_NAMES: Readonly<Record<Locale, string>> = { en: 'English', vi: 'Tiếng Việt' };

const CATEGORY_TEXT: Readonly<Record<NotificationCategory, { label: Text; detail: Text }>> = {
  morning: { label: 'morning', detail: 'morningDetail' },
  lunch: { label: 'lunch', detail: 'lunchDetail' },
  afternoon: { label: 'afternoon', detail: 'afternoonDetail' },
};

const PERMISSION_TEXT: Readonly<Record<Platform['kind'], Readonly<Record<PermissionState, Text>>>> =
  {
    android: {
      granted: 'notificationsOn',
      prompt: 'notificationsPrompt',
      denied: 'notificationsDenied',
    },
    web: { granted: 'browserOn', prompt: 'browserPrompt', denied: 'browserDenied' },
  };

type UsageState = 'unsupported' | 'on' | 'off' | 'preview';
const USAGE_TEXT: Readonly<Record<UsageState, Text>> = {
  unsupported: 'usageUnsupported',
  on: 'usageOn',
  off: 'usageOff',
  preview: 'usagePreview',
};

const ALL_ON = Object.fromEntries(
  NOTIFICATION_CATEGORIES.map((category) => [category, true]),
) as NotificationPrefs;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, testId: string): HTMLButtonElement {
  const node = element('button', className);
  node.type = 'button';
  node.dataset.testid = testId;
  return node;
}

function section(): { root: HTMLElement; heading: HTMLElement; card: HTMLElement } {
  const root = element('section', 'sr-set__section');
  const heading = element('h3', 'sr-set__heading');
  const card = element('div', 'sr-set__card');
  root.append(heading, card);
  return { root, heading, card };
}

/** Dispatches the change (ARCHITECTURE §5.1); `true` when main.ts claimed it with preventDefault(). */
function announce(key: SettingKey): boolean {
  const detail: SettingsChangedEventDetail = { key };
  return !window.dispatchEvent(
    new CustomEvent(SETTINGS_CHANGED_EVENT, { detail, cancelable: true }),
  );
}

const report = (error: unknown): void => {
  console.error('Sleep Reminder settings:', error);
};

/** Page reload used by the outfit fallback; replaceable in tests (jsdom cannot navigate). */
export const page = { reload: (): void => window.location.reload() };

export function mountSettings(
  host: HTMLElement,
  deps: { platform: Platform; clock: Clock },
): { open(): void; destroy(): void } {
  const { platform, clock } = deps;
  const { storage, notifier, screenEvents } = platform;
  const android = platform.kind === 'android';
  const sheet = createSheet(host, { testId: TEST_IDS.settings, title: () => t('title') });
  sheet.element.classList.add('sr-set');
  const diary = mountDiary(host, { platform, onBack: () => open() });

  // Language: a radio group, each option in its own language.
  const language = section();
  language.heading.id = 'sr-set-language';
  language.heading.textContent = LANGUAGE_HEADING;
  language.card.classList.add('sr-set__langs');
  language.card.setAttribute('role', 'radiogroup');
  language.card.setAttribute('aria-labelledby', language.heading.id);
  const languageInputs = LOCALES.map((locale) => {
    const option = element('label', 'sr-set__lang');
    option.lang = locale;
    const input = element('input', 'sr-set__lang-input');
    input.type = 'radio';
    input.name = 'sr-language';
    input.value = locale;
    input.dataset.testid = `language-${locale}`;
    option.append(input, element('span', 'sr-set__lang-name', LANGUAGE_NAMES[locale]));
    language.card.append(option);
    input.addEventListener('change', () => {
      if (input.checked) chooseLanguage(locale).catch(report);
    });
    return input;
  });

  // Reminders.
  const reminders = section();
  const switches = {} as Record<NotificationCategory, HTMLInputElement>;
  const categoryNodes = {} as Record<
    NotificationCategory,
    { label: HTMLElement; detail: HTMLElement }
  >;
  for (const category of NOTIFICATION_CATEGORIES) {
    const row = element('label', 'sr-set__row');
    const text = element('span', 'sr-set__text');
    const label = element('span', 'sr-set__label');
    const detail = element('span', 'sr-set__detail');
    text.append(label, detail);
    const input = element('input', 'sr-switch');
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.dataset.testid = `notify-${category}`;
    input.checked = true;
    row.append(text, input);
    reminders.card.append(row);
    switches[category] = input;
    categoryNodes[category] = { label, detail };
  }
  const permissionNote = element('p', 'sr-set__note');
  permissionNote.dataset.testid = 'notification-status';
  const exactNote = element('p', 'sr-set__note sr-set__note--warn');
  exactNote.dataset.testid = 'exact-alarm-warning';
  exactNote.hidden = true;
  const actions = element('div', 'sr-set__actions');
  const allowButton = button('sr-btn', 'notification-allow');
  allowButton.hidden = true;
  const testButton = button('sr-btn sr-btn--soft', 'test-notification');
  actions.append(allowButton, testButton);
  const testFeedback = element('p', 'sr-set__feedback');
  testFeedback.setAttribute('aria-live', 'polite');
  reminders.root.append(permissionNote, exactNote, actions, testFeedback);

  // Sleep diary.
  const sleep = section();
  const usageRow = element('div', 'sr-set__row');
  const usageText = element('span', 'sr-set__text');
  const usageLabel = element('span', 'sr-set__label');
  const usageStatus = element('span', 'sr-set__detail');
  usageStatus.dataset.testid = 'usage-status';
  usageText.append(usageLabel, usageStatus);
  const usageButton = button('sr-btn sr-btn--small', 'usage-access');
  usageButton.hidden = !android;
  usageRow.append(usageText, usageButton);
  const diaryButton = button('sr-set__row sr-set__link', 'open-diary');
  const diaryLabel = element('span', 'sr-set__label');
  diaryButton.append(diaryLabel, element('span', 'sr-set__chevron', '›'));
  sleep.card.append(usageRow, diaryButton);
  const usageNote = element('p', 'sr-set__note');
  sleep.root.append(usageNote);

  // Outfit.
  const outfit = section();
  const resetButton = button('sr-set__row sr-set__link', 'reset-outfit');
  const resetText = element('span', 'sr-set__text');
  const resetLabel = element('span', 'sr-set__label');
  const resetDetail = element('span', 'sr-set__detail');
  resetText.append(resetLabel, resetDetail);
  resetButton.append(resetText);
  outfit.card.append(resetButton);
  const outfitFeedback = element('p', 'sr-set__feedback');
  outfitFeedback.setAttribute('aria-live', 'polite');
  outfit.root.append(outfitFeedback);

  // About.
  const about = section();
  const aboutRow = element('div', 'sr-set__row');
  const aboutText = element('span', 'sr-set__text');
  const aboutDetail = element('span', 'sr-set__detail');
  aboutText.append(element('span', 'sr-set__label', 'Sleep Reminder'), aboutDetail);
  const versionBadge = element('span', 'sr-set__badge', `v${version}`);
  versionBadge.dataset.testid = 'app-version';
  aboutRow.append(aboutText, versionBadge);
  about.card.append(aboutRow);

  sheet.body.append(language.root, reminders.root, sleep.root, outfit.root, about.root);

  /** State shown in words; `paint` writes it again after a language change. */
  let permission: PermissionState | null = null;
  let usage: UsageState | null = null;
  const flashes = new Map<HTMLElement, { key: Text; token: object }>();

  const paint = (locale: Locale): void => {
    sheet.element.lang = locale;
    for (const input of languageInputs) input.checked = input.value === locale;
    reminders.heading.textContent = t('reminders');
    for (const category of NOTIFICATION_CATEGORIES) {
      categoryNodes[category].label.textContent = t(CATEGORY_TEXT[category].label);
      categoryNodes[category].detail.textContent = t(CATEGORY_TEXT[category].detail);
    }
    permissionNote.textContent = permission ? t(PERMISSION_TEXT[platform.kind][permission]) : '';
    exactNote.textContent = t('exactOff');
    allowButton.textContent = t('allow');
    testButton.textContent = t('test');
    sleep.heading.textContent = t('sleepDiary');
    usageLabel.textContent = t('usageAccess');
    usageStatus.textContent = usage ? t(USAGE_TEXT[usage]) : '';
    usageButton.textContent = t('usageOpen');
    diaryLabel.textContent = t('openDiary');
    usageNote.textContent = t(android ? 'usageNote' : 'usageNotePreview');
    outfit.heading.textContent = t('outfit');
    resetLabel.textContent = t('resetOutfit');
    resetDetail.textContent = t('resetOutfitDetail');
    about.heading.textContent = t('about');
    aboutDetail.textContent = t('aboutDetail');
    for (const [node, { key }] of flashes) node.textContent = t(key);
  };
  const stopFollowing = followLocale(paint);

  const flash = (node: HTMLElement, key: Text): void => {
    const token = {};
    flashes.set(node, { key, token });
    node.textContent = t(key);
    window.setTimeout(() => {
      if (flashes.get(node)?.token !== token) return;
      flashes.delete(node);
      node.textContent = '';
    }, 3500);
  };

  async function refresh(): Promise<void> {
    const prefs = (await storage.getSetting('notificationPrefs')) ?? ALL_ON;
    // A switch missing from older saved prefs counts as on, like in the planner.
    for (const category of NOTIFICATION_CATEGORIES) {
      switches[category].checked = prefs[category] !== false;
    }

    permission = await notifier.permission();
    allowButton.hidden = permission !== 'prompt';
    permissionNote.dataset.state = permission;
    exactNote.hidden = (await notifier.exactAlarms()) !== 'denied';

    if (android) {
      const status = await screenEvents.status();
      usage = !status.supported ? 'unsupported' : status.granted ? 'on' : 'off';
      usageStatus.dataset.state = usage === 'on' ? 'on' : 'off';
      usageButton.hidden = !status.supported;
    } else {
      usage = 'preview';
      usageStatus.dataset.state = 'preview';
    }
    paint(getLocale());
  }

  async function chooseLanguage(choice: Locale): Promise<void> {
    await storage.setSetting(LANGUAGE_SETTING, choice);
    // main.ts claims the change and switches the whole UI; without it, switch here.
    if (!announce(LANGUAGE_SETTING)) setLocale(choice);
  }

  async function savePrefs(): Promise<void> {
    const prefs = Object.fromEntries(
      NOTIFICATION_CATEGORIES.map((category) => [category, switches[category].checked]),
    ) as NotificationPrefs;
    await storage.setSetting('notificationPrefs', prefs);
    if (announce('notificationPrefs')) return;
    // Fallback while main.ts does not claim the event: resync the plan here (install seed).
    const seed = await storage.getSetting('installSeed');
    if (seed) await notifier.sync(buildPlan(clock.now(), PLAN_DAYS, seed, prefs));
  }
  for (const category of NOTIFICATION_CATEGORIES) {
    switches[category].addEventListener('change', () => {
      savePrefs().catch(report);
    });
  }

  allowButton.addEventListener('click', () => {
    notifier.requestPermission().then(refresh).catch(report);
  });

  let testCount = 0;
  testButton.addEventListener('click', () => {
    const category =
      NOTIFICATION_CATEGORIES[testCount++ % NOTIFICATION_CATEGORIES.length] ?? 'morning';
    const pool = MESSAGES[category];
    const body = pool[Math.floor(Math.random() * pool.length)] ?? '';
    notifier
      .showNow({ title: NOTIFICATION_TITLES[category], body, category })
      .then(() => flash(testFeedback, 'testSent'))
      .catch((error: unknown) => {
        flash(testFeedback, 'testFailed');
        report(error);
      });
  });

  usageButton.addEventListener('click', () => {
    screenEvents.openSettings().catch(report);
  });
  diaryButton.addEventListener('click', () => {
    sheet.close();
    diary.open();
  });
  resetButton.addEventListener('click', () => {
    storage
      .setSetting('outfitOverride', null)
      .then(() => {
        if (announce('outfitOverride')) flash(outfitFeedback, 'outfitReset');
        // Fallback while main.ts does not claim the event: restart so it reads the setting again.
        else page.reload();
      })
      .catch(report);
  });

  // Coming back from a system settings screen: show the new state.
  const onVisible = (): void => {
    if (!document.hidden && sheet.isOpen()) refresh().catch(report);
  };
  document.addEventListener('visibilitychange', onVisible);

  function open(): void {
    sheet.open();
    refresh().catch(report);
  }

  return {
    open,
    destroy() {
      stopFollowing();
      document.removeEventListener('visibilitychange', onVisible);
      diary.destroy();
      sheet.destroy();
    },
  };
}

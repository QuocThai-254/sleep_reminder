/**
 * Settings sheet (session 05; PROJECT AC2.8, AC10.2): reminder switches, notification status and a test
 * notification, the sleep diary (usage access and viewer), outfit reset, about and version.
 */
import { version } from '../../../package.json';
import type {
  Clock,
  NotificationCategory,
  NotificationPrefs,
  Platform,
  SettingKey,
} from '../../contracts';
import { NOTIFICATION_CATEGORIES, PLAN_DAYS, TEST_IDS } from '../../contracts';
import { MESSAGES, NOTIFICATION_TITLES } from '../../content';
import { buildPlan } from '../../core';
import { mountDiary } from '../diary';
import { createSheet } from '../shell';
import './settings.css';

/**
 * Window event announcing a setting that main.ts keeps in memory (cancelable; main.ts calls
 * `preventDefault()` when it applied the change). Mirrors SETTINGS_CHANGED_EVENT of the contracts.
 */
export const SETTINGS_CHANGED_EVENT = 'sr:settings-changed';

export const CATEGORY_ROWS: Readonly<
  Record<NotificationCategory, { label: string; detail: string }>
> = {
  morning: { label: 'Morning', detail: '08:00 · good morning' },
  lunch: { label: 'Lunch', detail: '11:00 · time to order lunch' },
  afternoon: { label: 'Afternoon', detail: 'Two little check-ins, 13:00–18:00' },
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

function button(className: string, text: string, testId: string): HTMLButtonElement {
  const node = element('button', className, text);
  node.type = 'button';
  node.dataset.testid = testId;
  return node;
}

function section(title: string): { root: HTMLElement; card: HTMLElement } {
  const root = element('section', 'sr-set__section');
  const card = element('div', 'sr-set__card');
  root.append(element('h3', 'sr-set__heading', title), card);
  return { root, card };
}

/** Dispatches the change; `true` when main.ts claimed it. */
function announce(key: SettingKey): boolean {
  return !window.dispatchEvent(
    new CustomEvent(SETTINGS_CHANGED_EVENT, { detail: { key }, cancelable: true }),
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
  const sheet = createSheet(host, { testId: TEST_IDS.settings, title: 'Settings' });
  sheet.element.classList.add('sr-set');
  const diary = mountDiary(host, { platform, onBack: () => open() });

  // Reminders.
  const reminders = section('Reminders');
  const switches = {} as Record<NotificationCategory, HTMLInputElement>;
  for (const category of NOTIFICATION_CATEGORIES) {
    const row = element('label', 'sr-set__row');
    const text = element('span', 'sr-set__text');
    text.append(
      element('span', 'sr-set__label', CATEGORY_ROWS[category].label),
      element('span', 'sr-set__detail', CATEGORY_ROWS[category].detail),
    );
    const input = element('input', 'sr-switch');
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.dataset.testid = `notify-${category}`;
    input.checked = true;
    row.append(text, input);
    reminders.card.append(row);
    switches[category] = input;
  }
  const permissionNote = element('p', 'sr-set__note');
  permissionNote.dataset.testid = 'notification-status';
  const exactNote = element(
    'p',
    'sr-set__note sr-set__note--warn',
    'Exact alarms are off, so reminders can come a few minutes late. Turn on Android Settings › Apps › ' +
      'Special app access › Alarms & reminders › Sleep Reminder.',
  );
  exactNote.dataset.testid = 'exact-alarm-warning';
  exactNote.hidden = true;
  const actions = element('div', 'sr-set__actions');
  const allowButton = button('sr-btn', 'Allow notifications', 'notification-allow');
  allowButton.hidden = true;
  const testButton = button('sr-btn sr-btn--soft', 'Send a test notification', 'test-notification');
  actions.append(allowButton, testButton);
  const testFeedback = element('p', 'sr-set__feedback');
  testFeedback.setAttribute('aria-live', 'polite');
  reminders.root.append(permissionNote, exactNote, actions, testFeedback);

  // Sleep diary.
  const sleep = section('Sleep diary');
  const usageRow = element('div', 'sr-set__row');
  const usageText = element('span', 'sr-set__text');
  const usageStatus = element('span', 'sr-set__detail');
  usageStatus.dataset.testid = 'usage-status';
  usageText.append(element('span', 'sr-set__label', 'Usage access'), usageStatus);
  const usageButton = button('sr-btn sr-btn--small', 'Open', 'usage-access');
  usageButton.hidden = !android;
  usageRow.append(usageText, usageButton);
  const diaryButton = button('sr-set__row sr-set__link', '', 'open-diary');
  diaryButton.append(
    element('span', 'sr-set__label', 'Open sleep diary'),
    element('span', 'sr-set__chevron', '›'),
  );
  sleep.card.append(usageRow, diaryButton);
  sleep.root.append(
    element(
      'p',
      'sr-set__note',
      android
        ? 'Usage access lets the app read only when the screen turned on or off and when the phone was unlocked, to note the time of falling asleep. Nothing leaves the phone.'
        : 'Web preview: the diary reads the synthetic screen events added in the debug panel.',
    ),
  );

  // Outfit.
  const outfit = section('Outfit');
  const resetButton = button('sr-set__row sr-set__link', '', 'reset-outfit');
  const resetText = element('span', 'sr-set__text');
  resetText.append(
    element('span', 'sr-set__label', 'Reset outfit'),
    element('span', 'sr-set__detail', 'He dresses for the time of day again'),
  );
  resetButton.append(resetText);
  outfit.card.append(resetButton);
  const outfitFeedback = element('p', 'sr-set__feedback');
  outfitFeedback.setAttribute('aria-live', 'polite');
  outfit.root.append(outfitFeedback);

  // About.
  const about = section('About');
  const aboutRow = element('div', 'sr-set__row');
  const aboutText = element('span', 'sr-set__text');
  aboutText.append(
    element('span', 'sr-set__label', 'Sleep Reminder'),
    element('span', 'sr-set__detail', 'Everything stays on this phone: no account, no internet.'),
  );
  const versionBadge = element('span', 'sr-set__badge', `v${version}`);
  versionBadge.dataset.testid = 'app-version';
  aboutRow.append(aboutText, versionBadge);
  about.card.append(aboutRow);

  sheet.body.append(reminders.root, sleep.root, outfit.root, about.root);

  const flash = (node: HTMLElement, message: string): void => {
    node.textContent = message;
    window.setTimeout(() => {
      if (node.textContent === message) node.textContent = '';
    }, 3500);
  };

  async function refresh(): Promise<void> {
    const prefs = (await storage.getSetting('notificationPrefs')) ?? ALL_ON;
    for (const category of NOTIFICATION_CATEGORIES) switches[category].checked = prefs[category];

    const permission = await notifier.permission();
    allowButton.hidden = permission !== 'prompt';
    permissionNote.dataset.state = permission;
    permissionNote.textContent = android
      ? {
          granted: 'Notifications are on.',
          prompt: 'Notifications are off. Allow them to get the reminders.',
          denied:
            'Notifications are blocked. Turn them on in Android Settings › Apps › Sleep Reminder › Notifications.',
        }[permission]
      : {
          granted: 'Browser notifications are on; reminders also show inside the app.',
          prompt:
            'Reminders show inside the app. Allow browser notifications to get them from the system too.',
          denied: 'Browser notifications are blocked; reminders still show inside the app.',
        }[permission];
    exactNote.hidden = (await notifier.exactAlarms()) !== 'denied';

    if (android) {
      const status = await screenEvents.status();
      usageStatus.textContent = !status.supported
        ? 'Needs Android 9 or newer; only screen-offs inside the app are noted'
        : status.granted
          ? 'On'
          : 'Off · tap Open and allow Sleep Reminder';
      usageStatus.dataset.state = status.supported && status.granted ? 'on' : 'off';
      usageButton.hidden = !status.supported;
    } else {
      usageStatus.textContent = 'Not needed in the preview';
      usageStatus.dataset.state = 'preview';
    }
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
      .then(() => flash(testFeedback, 'Sent. Check the notification bar.'))
      .catch((error: unknown) => {
        flash(testFeedback, 'Could not send: notifications are blocked.');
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
        if (announce('outfitOverride')) flash(outfitFeedback, 'He follows the time again.');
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
      document.removeEventListener('visibilitychange', onVisible);
      diary.destroy();
      sheet.destroy();
    },
  };
}

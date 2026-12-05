/**
 * Sleep-diary viewer (session 05; PROJECT AC7.5), opened only from Settings: one row per night with the
 * date, time and value of the entry, newest first, and "Clear all" with an inline confirmation. The
 * chrome follows the UI language; the value "khò khò" is the owner's Vietnamese word (lang="vi").
 */
import type { Locale, Platform, SleepLogEntry } from '../../contracts';
import { TEST_IDS } from '../../contracts';
import { followLocale, getLocale } from '../../i18n';
import { createSheet } from '../shell';
import { t } from './strings';
import './diary.css';

const CONFIRM_MS = 4000;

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

/**
 * `at` is ISO 8601 local time with offset: its own date and time are shown, never converted. The date
 * and the 24-hour time read the same in both languages; the weekday follows the UI language.
 */
export function describeEntry(
  entry: SleepLogEntry,
  locale: Locale = getLocale(),
): {
  date: string;
  weekday: string;
  time: string;
} {
  const date = entry.at.slice(0, 10);
  const [year, month, day] = date.split('-').map(Number);
  const weekday =
    year && month && day
      ? new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
          new Date(Date.UTC(year, month - 1, day)),
        )
      : '';
  return { date, weekday, time: entry.at.slice(11, 16) };
}

function row(entry: SleepLogEntry, locale: Locale): HTMLLIElement {
  const { date, weekday, time } = describeEntry(entry, locale);
  const item = element('li', 'sr-diary__item');
  item.dataset.night = entry.night;
  const when = element('span', 'sr-diary__when');
  when.append(
    element('span', 'sr-diary__weekday', weekday),
    element('span', 'sr-diary__date', date),
  );
  const value = element('span', 'sr-diary__value', entry.value);
  // Vietnamese in either UI language (QA-009, WCAG 3.1.2).
  value.lang = 'vi';
  item.append(when, element('span', 'sr-diary__time', time), value);
  return item;
}

export function mountDiary(
  host: HTMLElement,
  deps: { platform: Platform; onBack?: () => void },
): { open(): void; close(): void; destroy(): void } {
  const { storage } = deps.platform;
  let entries: readonly SleepLogEntry[] = [];
  let confirming = false;
  let confirmTimer: number | undefined;
  const resetConfirm = (): void => {
    window.clearTimeout(confirmTimer);
    confirming = false;
    clearButton.classList.remove('sr-diary__clear--confirm');
    clearButton.textContent = t('clear');
  };
  const sheet = createSheet(host, {
    testId: TEST_IDS.diary,
    title: () => t('title'),
    onClose: resetConfirm,
  });

  const back = element('button', 'sr-diary__back');
  back.type = 'button';
  // Android Back activates this control (src/platform/android/back.ts): the diary returns to Settings.
  back.dataset.back = '';
  back.hidden = deps.onBack === undefined;
  back.addEventListener('click', () => {
    sheet.close();
    deps.onBack?.();
  });
  const intro = element('p', 'sr-diary__intro');
  const list = element('ul', 'sr-diary__list');
  list.dataset.testid = 'diary-list';
  const empty = element('div', 'sr-diary__empty');
  const emptyTitle = element('p', 'sr-diary__empty-title');
  const emptyHint = element('p', 'sr-diary__empty-hint');
  empty.append(emptyTitle, emptyHint);
  const clearButton = element('button', 'sr-diary__clear');
  clearButton.type = 'button';
  clearButton.dataset.testid = 'diary-clear';
  sheet.body.append(back, intro, list, empty, clearButton);

  const paintList = (locale: Locale): void => {
    list.replaceChildren(...entries.map((entry) => row(entry, locale)));
    list.hidden = entries.length === 0;
    empty.hidden = entries.length > 0;
    clearButton.hidden = entries.length === 0;
  };
  const stopFollowing = followLocale((locale) => {
    sheet.element.lang = locale;
    back.textContent = t('back');
    intro.textContent = t('intro');
    emptyTitle.textContent = t('emptyTitle');
    emptyHint.textContent = t('emptyHint');
    clearButton.textContent = confirming ? t('clearConfirm') : t('clear');
    paintList(locale);
  });

  const render = async (): Promise<void> => {
    entries = await storage.listSleepEntries();
    paintList(getLocale());
  };

  clearButton.addEventListener('click', () => {
    if (!confirming) {
      confirming = true;
      clearButton.classList.add('sr-diary__clear--confirm');
      clearButton.textContent = t('clearConfirm');
      confirmTimer = window.setTimeout(resetConfirm, CONFIRM_MS);
      return;
    }
    resetConfirm();
    void storage
      .clearSleepEntries()
      .then(render)
      .catch((error: unknown) =>
        console.error('Sleep Reminder: clearing the diary failed.', error),
      );
  });

  return {
    open() {
      resetConfirm();
      void render().catch((error: unknown) =>
        console.error('Sleep Reminder: diary failed.', error),
      );
      sheet.open();
    },
    close: () => sheet.close(),
    destroy() {
      resetConfirm();
      stopFollowing();
      sheet.destroy();
    },
  };
}

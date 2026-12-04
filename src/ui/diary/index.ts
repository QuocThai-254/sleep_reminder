/**
 * Sleep-diary viewer (session 05; PROJECT AC7.5), opened only from Settings: one row per night with the
 * date, time and value of the entry, newest first, and "Clear all" with an inline confirmation.
 */
import type { Platform, SleepLogEntry } from '../../contracts';
import { TEST_IDS } from '../../contracts';
import { createSheet } from '../shell';
import './diary.css';

const CONFIRM_MS = 4000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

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

/** `at` is ISO 8601 local time with offset: its own date and time are shown, never converted. */
export function describeEntry(entry: SleepLogEntry): {
  date: string;
  weekday: string;
  time: string;
} {
  const date = entry.at.slice(0, 10);
  const [year, month, day] = date.split('-').map(Number);
  const weekday =
    year && month && day
      ? (WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? '')
      : '';
  return { date, weekday, time: entry.at.slice(11, 16) };
}

function row(entry: SleepLogEntry): HTMLLIElement {
  const { date, weekday, time } = describeEntry(entry);
  const item = element('li', 'sr-diary__item');
  item.dataset.night = entry.night;
  const when = element('span', 'sr-diary__when');
  when.append(
    element('span', 'sr-diary__weekday', weekday),
    element('span', 'sr-diary__date', date),
  );
  item.append(
    when,
    element('span', 'sr-diary__time', time),
    element('span', 'sr-diary__value', entry.value),
  );
  return item;
}

export function mountDiary(
  host: HTMLElement,
  deps: { platform: Platform; onBack?: () => void },
): { open(): void; close(): void; destroy(): void } {
  const { storage } = deps.platform;
  let confirmTimer: number | undefined;
  const resetConfirm = (): void => {
    window.clearTimeout(confirmTimer);
    clearButton.classList.remove('sr-diary__clear--confirm');
    clearButton.textContent = 'Clear all';
  };
  const sheet = createSheet(host, {
    testId: TEST_IDS.diary,
    title: 'Sleep diary',
    onClose: resetConfirm,
  });

  const back = element('button', 'sr-diary__back', '‹ Settings');
  back.type = 'button';
  back.hidden = deps.onBack === undefined;
  back.addEventListener('click', () => {
    sheet.close();
    deps.onBack?.();
  });
  const intro = element(
    'p',
    'sr-diary__intro',
    'When the phone was put down for the night. Saved only on this phone.',
  );
  const list = element('ul', 'sr-diary__list');
  list.dataset.testid = 'diary-list';
  const empty = element('div', 'sr-diary__empty');
  empty.append(
    element('p', 'sr-diary__empty-title', 'No nights yet'),
    element(
      'p',
      'sr-diary__empty-hint',
      'A night shows up here after the app is opened the next morning.',
    ),
  );
  const clearButton = element('button', 'sr-diary__clear', 'Clear all');
  clearButton.type = 'button';
  clearButton.dataset.testid = 'diary-clear';
  sheet.body.append(back, intro, list, empty, clearButton);

  const render = async (): Promise<void> => {
    const entries = await storage.listSleepEntries();
    list.replaceChildren(...entries.map(row));
    list.hidden = entries.length === 0;
    empty.hidden = entries.length > 0;
    clearButton.hidden = entries.length === 0;
  };

  clearButton.addEventListener('click', () => {
    if (!clearButton.classList.contains('sr-diary__clear--confirm')) {
      clearButton.classList.add('sr-diary__clear--confirm');
      clearButton.textContent = 'Tap again to delete every night';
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
      sheet.destroy();
    },
  };
}

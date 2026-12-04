/**
 * STUB written by session 01; owner: session 05 (T44).
 * Sleep-diary viewer opened from Settings: date, time and value per night, newest first, plus
 * "Clear all" (PROJECT AC7.5). Only Settings uses this entry point.
 */
import type { Platform, SleepLogEntry } from '../../contracts';
import { TEST_IDS } from '../../contracts';
import { createSheet } from '../shell';
import './diary.css';

function describe(entry: SleepLogEntry): string {
  // `at` is ISO 8601 local time with offset: keep its own date and HH:MM.
  return `${entry.at.slice(0, 10)}  ${entry.at.slice(11, 16)}  ${entry.value}`;
}

export function mountDiary(
  host: HTMLElement,
  deps: { platform: Platform },
): { open(): void; destroy(): void } {
  const { storage } = deps.platform;
  const sheet = createSheet(host, { testId: TEST_IDS.diary, title: 'Sleep diary' });
  const list = document.createElement('ul');
  list.className = 'sr-diary__list';
  const empty = document.createElement('p');
  empty.className = 'sr-diary__empty';
  empty.textContent = 'No entries yet.';
  const clearButton = document.createElement('button');
  clearButton.type = 'button';
  clearButton.className = 'sr-diary__clear';
  clearButton.textContent = 'Clear all';
  sheet.body.append(list, empty, clearButton);

  const render = async (): Promise<void> => {
    const entries = await storage.listSleepEntries();
    list.replaceChildren(
      ...entries.map((entry) => {
        const item = document.createElement('li');
        item.textContent = describe(entry);
        return item;
      }),
    );
    empty.hidden = entries.length > 0;
    clearButton.disabled = entries.length === 0;
  };
  clearButton.addEventListener('click', () => {
    void storage.clearSleepEntries().then(render);
  });

  return {
    open() {
      void render();
      sheet.open();
    },
    destroy: () => sheet.destroy(),
  };
}

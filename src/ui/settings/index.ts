/**
 * STUB written by session 01; owner: session 05 (T44).
 * Settings sheet with the entry to the sleep diary. Notification switches, test notification,
 * usage-access status, reset outfit, about and version come with T44 (PROJECT AC10.2).
 */
import type { Clock, Platform } from '../../contracts';
import { TEST_IDS } from '../../contracts';
import { mountDiary } from '../diary';
import { createSheet } from '../shell';
import './settings.css';

export function mountSettings(
  host: HTMLElement,
  deps: { platform: Platform; clock: Clock },
): { open(): void; destroy(): void } {
  const sheet = createSheet(host, { testId: TEST_IDS.settings, title: 'Settings' });
  const diary = mountDiary(host, { platform: deps.platform });

  const diaryButton = document.createElement('button');
  diaryButton.type = 'button';
  diaryButton.className = 'sr-settings__row';
  diaryButton.textContent = 'Sleep diary';
  diaryButton.addEventListener('click', () => {
    sheet.close();
    diary.open();
  });
  sheet.body.append(diaryButton);

  return {
    open: () => sheet.open(),
    destroy() {
      diary.destroy();
      sheet.destroy();
    },
  };
}

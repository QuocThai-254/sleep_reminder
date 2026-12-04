import type { NotifierPort, StoragePort } from '../contracts';
import { followLocale, resolveLocale, setLocale } from '../i18n';
import { t } from './strings';

export interface LanguageControl {
  /** Reads the saved language again and applies it (after Settings saved it). */
  apply(): Promise<void>;
  /** Stops following the language (tests). */
  stop(): void;
}

/**
 * Starts the UI language: applies the saved choice, or the device's, then keeps `<html lang>` and the
 * Android notification channel's name in the active language. A device language change re-applies it,
 * which matters only while nothing is saved.
 */
export async function startLanguage(deps: {
  storage: Pick<StoragePort, 'getSetting'>;
  notifier: Pick<NotifierPort, 'setChannelText'>;
  root: HTMLElement;
  events: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  report: (error: unknown) => void;
}): Promise<LanguageControl> {
  const apply = async (): Promise<void> => {
    setLocale(resolveLocale(await deps.storage.getSetting('language')));
  };
  await apply();
  const stopFollowing = followLocale((locale) => {
    deps.root.lang = locale;
    deps.notifier
      .setChannelText?.({ name: t('channelName'), description: t('channelDescription') })
      .catch(deps.report);
  });
  const onDeviceChange = (): void => {
    apply().catch(deps.report);
  };
  deps.events.addEventListener('languagechange', onDeviceChange);
  return {
    apply,
    stop() {
      stopFollowing();
      deps.events.removeEventListener('languagechange', onDeviceChange);
    },
  };
}

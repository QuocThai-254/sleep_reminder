import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SettingKey, SettingValues } from '../contracts';
import { getLocale, setLocale } from '../i18n';
import type { LanguageControl } from './language';
import { startLanguage } from './language';

const EN_CHANNEL = { name: 'Reminders', description: 'Morning, lunch and afternoon reminders' };
const VI_CHANNEL = { name: 'Lời nhắc', description: 'Lời nhắc buổi sáng, buổi trưa và buổi chiều' };

const started: LanguageControl[] = [];

afterEach(() => {
  for (const control of started.splice(0)) control.stop();
  setLocale('en');
  document.documentElement.lang = 'en';
});

/** Starts the language with `saved` as the stored choice; `rename` stands for the Android channel. */
async function start(
  saved: unknown,
  rename?: (text: { name: string; description: string }) => Promise<void>,
) {
  const settings: Record<string, unknown> = { language: saved };
  const storage = {
    getSetting: <K extends SettingKey>(key: K) =>
      Promise.resolve(settings[key] as SettingValues[K] | undefined),
  };
  const setChannelText = rename ? vi.fn(rename) : undefined;
  const report = vi.fn();
  const control = await startLanguage({
    storage,
    notifier: setChannelText ? { setChannelText } : {},
    root: document.documentElement,
    events: window,
    report,
  });
  started.push(control);
  return { control, settings, setChannelText, report };
}

describe('startLanguage', () => {
  it('starts in the saved language and names the page and the notification channel in it', async () => {
    const { setChannelText } = await start('vi', () => Promise.resolve());
    expect(getLocale()).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');
    expect(setChannelText?.mock.calls).toEqual([[VI_CHANNEL]]);
  });

  it('follows the device without a saved language or with one this version does not know', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['vi-VN', 'en-US']);
    await start(null);
    expect(getLocale()).toBe('vi');
    setLocale('en');
    await start('fr');
    expect(getLocale()).toBe('vi');
  });

  it('switches at once after the saved language changed and renames the channel each time', async () => {
    const { control, settings, setChannelText } = await start('en', () => Promise.resolve());
    settings.language = 'vi';
    await control.apply();
    expect(document.documentElement.lang).toBe('vi');
    await control.apply();
    settings.language = 'en';
    await control.apply();
    expect(document.documentElement.lang).toBe('en');
    expect(setChannelText?.mock.calls).toEqual([[EN_CHANNEL], [VI_CHANNEL], [EN_CHANNEL]]);
  });

  it('follows a device language change while nothing is saved', async () => {
    const device = vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
    await start(undefined);
    device.mockReturnValue(['vi-VN']);
    window.dispatchEvent(new Event('languagechange'));
    await vi.waitFor(() => {
      expect(getLocale()).toBe('vi');
    });
  });

  it('keeps the saved language when the device language changes', async () => {
    const device = vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
    const { control } = await start('en');
    device.mockReturnValue(['vi-VN']);
    window.dispatchEvent(new Event('languagechange'));
    await control.apply();
    expect(getLocale()).toBe('en');
  });

  it('works without a channel to rename and reports a failed rename', async () => {
    await start('vi');
    expect(document.documentElement.lang).toBe('vi');
    setLocale('en');
    const failure = new Error('channel busy');
    const { report } = await start('vi', () => Promise.reject(failure));
    await vi.waitFor(() => {
      expect(report).toHaveBeenCalledWith(failure);
    });
    expect(getLocale()).toBe('vi');
  });
});

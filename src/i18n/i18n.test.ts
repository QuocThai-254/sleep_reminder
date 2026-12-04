import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  defineStrings,
  deviceLocale,
  followLocale,
  getLocale,
  isLocale,
  resolveLocale,
  setLocale,
} from '.';

afterEach(() => {
  setLocale('en');
});

describe('deviceLocale', () => {
  it('takes the first preferred language the app has', () => {
    expect(deviceLocale(['vi-VN', 'en-US'])).toBe('vi');
    expect(deviceLocale(['en-US', 'vi-VN'])).toBe('en');
    expect(deviceLocale(['fr-FR', 'vi'])).toBe('vi');
    expect(deviceLocale(['VI_vn'])).toBe('vi');
  });

  it('falls back to English', () => {
    expect(deviceLocale(['fr-FR', 'de'])).toBe('en');
    expect(deviceLocale([])).toBe('en');
  });

  it('reads the browser preferences by default', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['vi-VN', 'en']);
    expect(deviceLocale()).toBe('vi');
  });
});

describe('resolveLocale', () => {
  it('prefers the saved language', () => {
    expect(resolveLocale('vi', 'en')).toBe('vi');
    expect(resolveLocale('en', 'vi')).toBe('en');
  });

  it('follows the device without a saved language or with one this version does not know', () => {
    for (const saved of [null, undefined, 'fr', 'VI', 42]) {
      expect(resolveLocale(saved, 'vi')).toBe('vi');
    }
    expect(isLocale('fr')).toBe(false);
  });
});

describe('setLocale and followLocale', () => {
  it('renders now and again after every change, until stopped', () => {
    const render = vi.fn();
    const stop = followLocale(render);
    expect(render.mock.calls).toEqual([['en']]);
    setLocale('vi');
    expect(getLocale()).toBe('vi');
    setLocale('vi');
    expect(render.mock.calls).toEqual([['en'], ['vi']]);
    stop();
    setLocale('en');
    expect(render).toHaveBeenCalledTimes(2);
  });

  it('keeps every subscription of the same render separately', () => {
    const render = vi.fn();
    const stopFirst = followLocale(render);
    const stopSecond = followLocale(render);
    stopFirst();
    setLocale('vi');
    expect(render).toHaveBeenCalledTimes(3);
    stopSecond();
  });

  it('still switches the other areas when one render throws', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failing = new Error('render failed');
    let calls = 0;
    const stopFailing = followLocale(() => {
      if (calls++ > 0) throw failing;
    });
    const after = vi.fn();
    const stopAfter = followLocale(after);
    setLocale('vi');
    expect(after).toHaveBeenLastCalledWith('vi');
    expect(error).toHaveBeenCalledWith(expect.any(String), failing);
    stopFailing();
    stopAfter();
  });
});

describe('defineStrings', () => {
  const t = defineStrings({
    en: { close: 'Close {title}', on: 'On', count: '{done} of {total}' },
    vi: { close: 'Đóng {title}', on: 'Bật', count: '{done}/{total}' },
  });

  it('gives the string in the active language with its placeholders filled', () => {
    expect(t('on')).toBe('On');
    expect(t('close', { title: 'settings' })).toBe('Close settings');
    setLocale('vi');
    expect(t('on')).toBe('Bật');
    expect(t('close', { title: 'cài đặt' })).toBe('Đóng cài đặt');
    expect(t('count', { done: 2, total: 3 })).toBe('2/3');
  });

  it('exposes both catalogs for the checks', () => {
    expect(t.catalogs.vi.on).toBe('Bật');
  });

  it('checks keys and placeholders at compile time', () => {
    // @ts-expect-error a key that is not in the catalog
    expect(t('off')).toBe('off');
    // @ts-expect-error a template with placeholders needs their values
    expect(t('close')).toBe('Close {title}');
    // @ts-expect-error a value for a placeholder the template does not have
    expect(t('close', { name: 'x' })).toBe('Close {title}');
    // @ts-expect-error a template without placeholders takes no values
    expect(t('on', { title: 'x' })).toBe('On');

    // @ts-expect-error Vietnamese misses an English key
    defineStrings({ en: { a: 'A', b: 'B' }, vi: { a: 'Á' } });
    // @ts-expect-error Vietnamese has a key English does not have
    defineStrings({ en: { a: 'A' }, vi: { a: 'Á', b: 'B' } });
  });
});

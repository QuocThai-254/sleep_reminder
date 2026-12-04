/**
 * UI language (session 01): the active language, the device default, per-area string catalogs and
 * re-rendering on a change (ARCHITECTURE §5.1). Each area keeps its chrome strings in
 * `src/<area>/strings.ts` (`defineStrings({ en, vi })`) and writes them to its DOM inside `followLocale`;
 * `main.ts` sets the language from the saved setting or the device.
 */
import type {
  DefineStrings,
  DeviceLocale,
  FollowLocale,
  GetLocale,
  Locale,
  ResolveLocale,
  SetLocale,
  StringCatalog,
  Translate,
} from '../contracts';
import { DEFAULT_LOCALE, LOCALES } from '../contracts';

export type { Locale, Translate };

const APP_LOCALES: ReadonlySet<string> = new Set(LOCALES);

export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && APP_LOCALES.has(value);

function devicePreferences(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  if (navigator.languages.length > 0) return navigator.languages;
  return navigator.language ? [navigator.language] : [];
}

/** The first app language among the device's preferred languages ("vi-VN" → vi), else English. */
export const deviceLocale: DeviceLocale = (preferred = devicePreferences()) => {
  for (const tag of preferred) {
    const language = tag.split(/[-_]/)[0]?.toLowerCase();
    if (isLocale(language)) return language;
  }
  return DEFAULT_LOCALE;
};

/**
 * The saved language, or the device's when none is saved. A value this version does not know (saved
 * by a newer one) also follows the device, and stays saved.
 */
export const resolveLocale: ResolveLocale = (saved, device = deviceLocale()) =>
  isLocale(saved) ? saved : device;

let active: Locale = deviceLocale();
const renders = new Set<(locale: Locale) => void>();

export const getLocale: GetLocale = () => active;

/** Switches the UI language: every `followLocale` render runs again, in the order they started. */
export const setLocale: SetLocale = (locale) => {
  if (locale === active) return;
  active = locale;
  for (const render of [...renders]) {
    try {
      render(locale);
    } catch (error) {
      // One area's failure must not leave the others in the old language.
      console.error('Sleep Reminder language:', error);
    }
  }
};

/** Runs `render` now and after every language change; the returned function stops it. */
export const followLocale: FollowLocale = (render) => {
  render(active);
  const entry = (locale: Locale): void => {
    render(locale);
  };
  renders.add(entry);
  return () => {
    renders.delete(entry);
  };
};

const PLACEHOLDER = /\{(\w+)\}/g;

function fill(template: string, values?: Readonly<Record<string, string | number>>): string {
  if (!values) return template;
  return template.replace(PLACEHOLDER, (match, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : match,
  );
}

/**
 * Defines one area's chrome strings: English is the source, Vietnamese must have exactly its keys.
 * `{name}` placeholders are filled from `t(key, { name })`.
 */
export const defineStrings: DefineStrings = (catalogs) => {
  const table: Readonly<Record<Locale, StringCatalog>> = catalogs;
  const t = (key: string, values?: Readonly<Record<string, string | number>>): string =>
    fill(table[active][key] ?? key, values);
  return Object.assign(t, { catalogs });
};

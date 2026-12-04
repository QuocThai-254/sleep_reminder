/**
 * UI language (owner decision 2026-12-04). The chrome (buttons, labels, headings, aria-labels, alt texts
 * and the Android notification channel) is English or Vietnamese. Not translated: the character's lines
 * and the notification titles and texts (the owner's Vietnamese content, ADR-009) and the debug panel.
 */
import type { SettingKey } from './storage';

/** UI languages, as primary language subtags. */
export const LOCALES = ['en', 'vi'] as const;
export type Locale = (typeof LOCALES)[number];

/** Language of a device whose preferred languages include none of `LOCALES`. */
export const DEFAULT_LOCALE: Locale = 'en';

/**
 * Setting with the language picked in Settings; `null` or absent follows the device. Whoever saves it
 * announces it with `SETTINGS_CHANGED_EVENT` (key `language`); `main.ts` claims the event and applies
 * the saved language to the whole UI.
 */
export const LANGUAGE_SETTING = 'language' satisfies SettingKey;

/** English strings of one area by key; `{name}` marks a placeholder. */
export type StringCatalog = Readonly<Record<string, string>>;

/** One area's strings in every language: Vietnamese has exactly the English keys. */
export interface StringCatalogs<E extends StringCatalog> {
  readonly en: E;
  readonly vi: { readonly [K in keyof E]: string };
}

/** Names of the `{name}` placeholders in a template. */
export type Placeholders<T extends string> = T extends `${string}{${infer Name}}${infer Rest}`
  ? Name | Placeholders<Rest>
  : never;

/** Values for the placeholders of a template: none when it has none. */
export type PlaceholderValues<T extends string> = [Placeholders<T>] extends [never]
  ? []
  : [values: Readonly<Record<Placeholders<T>, string | number>>];

/**
 * `t(key)` gives the string in the active language, `t(key, { name: value })` fills its placeholders.
 * `t.catalogs` holds both languages (for the catalog checks).
 */
export interface Translate<E extends StringCatalog> {
  <K extends keyof E & string>(key: K, ...values: PlaceholderValues<E[K]>): string;
  readonly catalogs: StringCatalogs<E>;
}

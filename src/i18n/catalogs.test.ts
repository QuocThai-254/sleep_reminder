/**
 * Checks every chrome string catalog of the app. Each area keeps its catalogs in
 * `src/<area>/strings.ts` (ARCHITECTURE §5.1), so loading those files finds all of them.
 */
import { describe, expect, it } from 'vitest';
import type { StringCatalog, StringCatalogs } from '../contracts';
import { LOCALES } from '../contracts';

type Catalogs = StringCatalogs<StringCatalog>;

const placeholders = (template: string): string =>
  [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort().join();

/** Second-person pronoun the Vietnamese chrome avoids. */
const SECOND_PERSON = /(^|[^\p{L}])bạn(?!\p{L})/iu;

/** Everything wrong with one area's catalogs; empty when both languages are complete. */
function catalogProblems(catalogs: Catalogs): string[] {
  const problems: string[] = [];
  const keys = Object.keys(catalogs.en);
  for (const locale of LOCALES) {
    const table: Readonly<Record<string, unknown>> = catalogs[locale];
    for (const key of keys) {
      const value = table[key];
      if (typeof value !== 'string' || value.trim() === '') {
        problems.push(`${locale}.${key} is missing or empty`);
      } else if (value !== value.trim()) {
        problems.push(`${locale}.${key} starts or ends with white space`);
      }
    }
    for (const key of Object.keys(table)) {
      if (!Object.hasOwn(catalogs.en, key)) problems.push(`${locale}.${key} is not an English key`);
    }
  }
  for (const key of keys) {
    const vi: unknown = catalogs.vi[key];
    if (typeof vi !== 'string') continue;
    if (placeholders(vi) !== placeholders(catalogs.en[key] ?? '')) {
      problems.push(`vi.${key} has other placeholders than English`);
    }
    if (SECOND_PERSON.test(vi)) problems.push(`vi.${key} uses "bạn"`);
  }
  return problems;
}

const modules = import.meta.glob<Record<string, unknown>>('/src/**/strings.ts', { eager: true });
const sources = import.meta.glob<string>(['/src/**/*.ts', '!/src/**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const translators = Object.entries(modules).flatMap(([file, exports]) =>
  Object.entries(exports).flatMap(([name, value]) =>
    typeof value === 'function' && 'catalogs' in value
      ? [{ name: `${file} ${name}`, file, catalogs: value.catalogs as Catalogs }]
      : [],
  ),
);

describe('chrome string catalogs', () => {
  it('finds missing, empty and extra keys, other placeholders and "bạn"', () => {
    const broken: Catalogs = {
      en: { title: 'Close {title}', on: 'On', off: 'Off', note: 'Note' },
      vi: { title: 'Đóng', on: ' ', note: 'Mời bạn xem', extra: 'Thêm' },
    };
    expect(catalogProblems(broken)).toEqual([
      'vi.on is missing or empty',
      'vi.off is missing or empty',
      'vi.extra is not an English key',
      'vi.title has other placeholders than English',
      'vi.note uses "bạn"',
    ]);
    expect(
      catalogProblems({ en: { a: 'A {n}', b: 'B ' }, vi: { a: '{n} Á', b: 'Bạn bè' } }),
    ).toEqual(['en.b starts or ends with white space', 'vi.b uses "bạn"']);
    expect(catalogProblems({ en: { a: 'Ban {n}' }, vi: { a: 'Bàn {n}' } })).toEqual([]);
  });

  it('are all defined in strings.ts files, so this test checks every one', () => {
    const importsDefineStrings = /import\s*\{[^}]*\bdefineStrings\b[^}]*\}\s*from/;
    const elsewhere = Object.entries(sources)
      .filter(([file, text]) => importsDefineStrings.test(text) && !file.endsWith('/strings.ts'))
      .map(([file]) => file);
    expect(elsewhere).toEqual([]);
    expect(
      Object.keys(modules).filter((file) => !translators.some((t) => t.file === file)),
    ).toEqual([]);
    expect(translators.length).toBeGreaterThan(0);
  });

  it.each(translators)('$name is complete in English and Vietnamese', ({ catalogs }) => {
    expect(catalogProblems(catalogs)).toEqual([]);
  });
});

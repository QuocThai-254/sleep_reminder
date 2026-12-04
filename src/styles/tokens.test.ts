import { describe, expect, it } from 'vitest';
import bubbleCss from '../ui/bubble/bubble.css?raw';
import shellCss from '../ui/shell/shell.css?raw';
import toastCss from '../ui/toast/toast.css?raw';
import baseCss from './base.css?raw';

/** The UI chrome of session 01 (ARCHITECTURE §5.1: UI chrome uses the shared tokens). */
const CHROME = {
  'ui/shell/shell.css': shellCss,
  'ui/bubble/bubble.css': bubbleCss,
  'ui/toast/toast.css': toastCss,
};

const withoutComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Custom properties declared in `css` (`--sr-name:`). */
const declared = (css: string): Set<string> =>
  new Set([...withoutComments(css).matchAll(/(--sr-[\w-]+)\s*:/g)].map((match) => match[1]!));

/** Matches of `pattern` in `css` without comments, as "file: match". */
function findIn(file: string, css: string, pattern: RegExp): string[] {
  return [...withoutComments(css).matchAll(pattern)].map((match) => `${file}: ${match[0]}`);
}

describe('UI chrome uses the design tokens (src/styles/base.css)', () => {
  it('has no raw colours', () => {
    // Colour functions and keywords count only as whole words, not inside token names (--sr-white).
    const colours =
      /#[0-9a-f]{3,8}\b|(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|(?<![\w-])(?:white|black)\b/gi;
    expect(Object.entries(CHROME).flatMap(([file, css]) => findIn(file, css, colours))).toEqual([]);
  });

  it('has no raw pixel sizes (0px aside)', () => {
    const sizes = /(?<![\w.-])(?!0px\b)(?:\d+\.?\d*|\.\d+)px\b/g;
    expect(Object.entries(CHROME).flatMap(([file, css]) => findIn(file, css, sizes))).toEqual([]);
  });

  it('only uses tokens that exist, unless the reference has a fallback', () => {
    const tokens = declared(baseCss);
    const missing = Object.entries({ 'styles/base.css': baseCss, ...CHROME }).flatMap(
      ([file, css]) => {
        const local = declared(css);
        return [...withoutComments(css).matchAll(/var\(\s*(--sr-[\w-]+)\s*(,)?/g)]
          .filter(([, name, fallback]) => !fallback && !tokens.has(name!) && !local.has(name!))
          .map(([, name]) => `${file}: ${name}`);
      },
    );
    expect(missing).toEqual([]);
  });
});

/** @vitest-environment node */
import { describe, expect, it } from 'vitest';
import project from '../../docs/PROJECT.md?raw';
import { NOTIFICATION_CATEGORIES, REACTION_IDS } from '../contracts';
import rawContent from './content.vi.json?raw';
import {
  FIXED_LINES,
  MAX_TEXT_LENGTH,
  MESSAGES,
  MESSAGES_PER_CATEGORY,
  MIN_LINES_PER_REACTION,
  NOTIFICATION_TITLES,
  REACTION_LINES,
  normalizeText,
  textLength,
  validateContent,
} from '.';

/**
 * SHA-256 of `JSON.stringify(JSON.parse(file))` for the content the supervisor reviewed (raw file
 * 71a106d3…, Prettier-formatted here). Any change to a text, a key or the order breaks this lock.
 */
const REVIEWED_CONTENT_SHA256 = '95233c818d939cb7274de8b86733ccc2f51c96f5bc76ec06946fd836fe5aa50d';

interface ContentJson {
  titles: Record<string, unknown>;
  messages: Record<string, unknown[]>;
  reactionLines: Record<string, unknown[]>;
  fixedLines: Record<string, unknown>;
  [key: string]: unknown;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** First capture of `pattern` in docs/PROJECT.md. */
function fromProject(pattern: RegExp): string {
  const value = pattern.exec(project)?.[1];
  if (value === undefined) throw new Error(`Not found in docs/PROJECT.md: ${pattern.source}`);
  return value;
}

/** A parsed copy of the real content, changed by `mutate`. */
function broken(mutate: (content: ContentJson) => void): unknown {
  const copy = JSON.parse(rawContent) as ContentJson;
  mutate(copy);
  return copy;
}

const allMessages = NOTIFICATION_CATEGORIES.flatMap((category) => MESSAGES[category]);
const allReactionLines = REACTION_IDS.flatMap((reaction) => REACTION_LINES[reaction]);
const allFixedLines = [FIXED_LINES.evening, FIXED_LINES.nightChill, FIXED_LINES.sleep];

describe('content.vi.json', () => {
  it('is the content the supervisor reviewed (canonical SHA-256 lock)', async () => {
    expect(await sha256Hex(JSON.stringify(JSON.parse(rawContent)))).toBe(REVIEWED_CONTENT_SHA256);
  });

  it('has exactly 50 messages per category (AC2.2)', () => {
    expect(MESSAGES_PER_CATEGORY).toBe(50);
    expect(Object.keys(MESSAGES)).toEqual([...NOTIFICATION_CATEGORIES]);
    for (const category of NOTIFICATION_CATEGORIES) expect(MESSAGES[category]).toHaveLength(50);
  });

  it('starts every pool with the owner sentence, verbatim (AC2.2)', () => {
    expect(MESSAGES.morning[0]).toBe(fromProject(/- morning: `([^`]+)`/));
    expect(MESSAGES.lunch[0]).toBe(fromProject(/- lunch: `([^`]+)`/));
    expect(MESSAGES.afternoon[0]).toBe(fromProject(/- afternoon: `([^`]+)`/));
  });

  it('keeps the fixed scene lines verbatim (AC4.3)', () => {
    expect(FIXED_LINES.evening).toBe(fromProject(/`evening` → `([^`]+)`/));
    expect(FIXED_LINES.nightChill).toBe(fromProject(/`night-chill` → `([^`]+)`/));
    expect(FIXED_LINES.sleep).toBe(fromProject(/`sleep` → `([^`]+)`/));
  });

  it('has a title for every category', () => {
    for (const category of NOTIFICATION_CATEGORIES) {
      expect(NOTIFICATION_TITLES[category].trim()).not.toBe('');
    }
  });

  it('has at least 3 lines for every reaction and no unknown reaction (AC4.2)', () => {
    expect(MIN_LINES_PER_REACTION).toBe(3);
    expect(Object.keys(REACTION_LINES).sort()).toEqual([...REACTION_IDS].sort());
    for (const reaction of REACTION_IDS) {
      expect(REACTION_LINES[reaction].length).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps every text non-empty, trimmed and at most 120 characters', () => {
    const texts = [
      ...allMessages,
      ...allReactionLines,
      ...allFixedLines,
      ...Object.values(NOTIFICATION_TITLES),
    ];
    expect(MAX_TEXT_LENGTH).toBe(120);
    for (const text of texts) {
      expect(text).toBe(text.trim());
      expect(text).not.toBe('');
      expect(textLength(text)).toBeLessThanOrEqual(120);
    }
  });

  it('has no duplicates after accent and case normalisation, across all pools', () => {
    const texts = [...allMessages, ...allReactionLines, ...allFixedLines];
    const keys = texts.map(normalizeText);
    expect(texts).toHaveLength(150 + allReactionLines.length + 3);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('is frozen', () => {
    expect(Object.isFrozen(MESSAGES)).toBe(true);
    expect(Object.isFrozen(MESSAGES.morning)).toBe(true);
    expect(Object.isFrozen(REACTION_LINES.hug)).toBe(true);
    expect(Object.isFrozen(FIXED_LINES)).toBe(true);
  });
});

describe('normalizeText', () => {
  it('ignores accents, đ, case, punctuation and emoji', () => {
    expect(normalizeText('Vợ IU ơi, dậy thui nè! ☀️')).toBe('vo iu oi day thui ne');
    expect(normalizeText('Đặt đồ ăn')).toBe(normalizeText('dat do an'));
    expect(normalizeText('Chào vợ iu')).not.toBe(normalizeText('Chào vợ yêu'));
  });

  it('counts characters as code points', () => {
    expect(textLength('vợ')).toBe(2);
    expect(textLength('🍱')).toBe(1);
  });
});

describe('validateContent', () => {
  it('accepts the real content and returns it unchanged', () => {
    expect(validateContent(JSON.parse(rawContent))).toEqual({
      titles: NOTIFICATION_TITLES,
      messages: MESSAGES,
      reactionLines: REACTION_LINES,
      fixedLines: FIXED_LINES,
    });
  });

  // Negative controls: every rule rejects a deliberately broken copy.
  it.each<[string, (content: ContentJson) => void, RegExp]>([
    ['49 messages', (c) => c.messages.morning?.pop(), /messages\.morning: expected exactly 50/],
    ['51 messages', (c) => c.messages.lunch?.push('Một tin nhắn mới'), /expected exactly 50/],
    [
      'a duplicate that differs only in accents and case',
      (c) => {
        const first = c.messages.afternoon?.[0];
        if (typeof first === 'string') c.messages.afternoon?.splice(1, 1, first.toUpperCase());
      },
      /messages\.afternoon\[1\]: duplicate of \[0\]/,
    ],
    [
      'a text longer than 120 characters',
      (c) => c.messages.morning?.splice(5, 1, 'a'.repeat(121)),
      /messages\.morning\[5\]: longer than 120/,
    ],
    ['an empty text', (c) => c.reactionLines.hug?.splice(0, 1, '  '), /hug\[0\]: empty/],
    [
      'a padded text',
      (c) => c.reactionLines.wave?.splice(1, 1, ' Hello '),
      /wave\[1\]: leading or trailing/,
    ],
    ['a number instead of a text', (c) => c.messages.lunch?.splice(2, 1, 42), /expected a string/],
    ['a missing category', (c) => delete c.messages.afternoon, /messages: missing "afternoon"/],
    ['a missing title', (c) => delete c.titles.lunch, /titles: missing "lunch"/],
    ['a missing reaction', (c) => delete c.reactionLines.yawn, /reactionLines: missing "yawn"/],
    [
      'an unknown reaction',
      (c) => (c.reactionLines.dance = ['a', 'b', 'c']),
      /unknown key "dance"/,
    ],
    [
      'a reaction with 2 lines',
      (c) => c.reactionLines.laugh?.pop(),
      /reactionLines\.laugh: expected at least 3/,
    ],
    ['a missing fixed line', (c) => delete c.fixedLines.sleep, /fixedLines: missing "sleep"/],
    ['an unknown top-level key', (c) => (c.extra = {}), /content: unknown key "extra"/],
  ])('rejects %s', (_name, mutate, message) => {
    expect(() => validateContent(broken(mutate))).toThrow(message);
  });

  it('rejects something that is not an object', () => {
    expect(() => validateContent([])).toThrow(/content: expected an object/);
    expect(() => validateContent(null)).toThrow(/content: expected an object/);
  });

  it('lists every problem at once', () => {
    const content = broken((c) => {
      c.messages.morning?.pop();
      delete c.reactionLines.hop;
    });
    expect(() => validateContent(content)).toThrow(/morning[\s\S]*hop/);
  });
});

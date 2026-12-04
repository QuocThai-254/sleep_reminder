/**
 * Vietnamese content (ADR-009): the 3 × 50 notification messages and their titles, the reaction lines
 * and the owner's fixed scene lines. The text lives in `content.vi.json` (drafted and reviewed by the
 * supervisor, the owner's sentences verbatim) and is validated when this module loads, so broken content
 * fails the tests and the app start instead of producing a wrong plan.
 */
import type {
  FixedLines,
  Messages,
  NotificationCategory,
  NotificationTitles,
  ReactionId,
  ReactionLines,
} from '../contracts';
import { NOTIFICATION_CATEGORIES, REACTION_IDS } from '../contracts';
import data from './content.vi.json';

/** Messages per notification category (PROJECT AC2.2). */
export const MESSAGES_PER_CATEGORY = 50;
/** Minimum lines per reaction (PROJECT AC4.2). */
export const MIN_LINES_PER_REACTION = 3;
/** Longest allowed text, in Unicode code points. */
export const MAX_TEXT_LENGTH = 120;

/** Everything `content.vi.json` holds, validated and frozen. */
export interface Content {
  titles: NotificationTitles;
  messages: Messages;
  reactionLines: ReactionLines;
  fixedLines: FixedLines;
}

const FIXED_LINE_KEYS = [
  'evening',
  'nightChill',
  'sleep',
] as const satisfies readonly (keyof FixedLines)[];
const ROOT_KEYS = ['titles', 'messages', 'reactionLines', 'fixedLines'] as const;

/** Comparison key for duplicate checks: no accents, no case, no punctuation or emoji. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Length in Unicode code points. */
export const textLength = (text: string): number => [...text].length;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function record(where: string, value: unknown, problems: string[]): Record<string, unknown> {
  if (isRecord(value)) return value;
  problems.push(`${where}: expected an object`);
  return {};
}

function checkKeys(
  where: string,
  value: Record<string, unknown>,
  keys: readonly string[],
  problems: string[],
): void {
  for (const key of keys) {
    if (!Object.hasOwn(value, key)) problems.push(`${where}: missing "${key}"`);
  }
  for (const key of Object.keys(value)) {
    if (!keys.includes(key)) problems.push(`${where}: unknown key "${key}"`);
  }
}

function checkText(where: string, value: unknown, problems: string[]): string {
  if (typeof value !== 'string') {
    problems.push(`${where}: expected a string`);
    return '';
  }
  if (value.trim() === '') problems.push(`${where}: empty`);
  else if (value !== value.trim()) problems.push(`${where}: leading or trailing whitespace`);
  if (textLength(value) > MAX_TEXT_LENGTH) {
    problems.push(`${where}: longer than ${MAX_TEXT_LENGTH} characters`);
  }
  return value;
}

/** A list of distinct texts; `size` is checked as an exact count or as a minimum. */
function checkPool(
  where: string,
  value: unknown,
  size: { exactly: number } | { atLeast: number },
  problems: string[],
): readonly string[] {
  if (!Array.isArray(value)) {
    problems.push(`${where}: expected a list`);
    return [];
  }
  const texts: string[] = [];
  const firstIndex = new Map<string, number>();
  value.forEach((item: unknown, index) => {
    const text = checkText(`${where}[${index}]`, item, problems);
    const key = normalizeText(text);
    const first = firstIndex.get(key);
    if (first !== undefined) problems.push(`${where}[${index}]: duplicate of [${first}]`);
    else firstIndex.set(key, index);
    texts.push(text);
  });
  if ('exactly' in size && texts.length !== size.exactly) {
    problems.push(`${where}: expected exactly ${size.exactly} texts, got ${texts.length}`);
  }
  if ('atLeast' in size && texts.length < size.atLeast) {
    problems.push(`${where}: expected at least ${size.atLeast} texts, got ${texts.length}`);
  }
  return Object.freeze(texts);
}

/**
 * Checks the shape of `content.vi.json` and returns it frozen. Throws one error that lists every
 * problem: missing or unknown keys, wrong counts, empty, padded or too long texts, duplicates inside a
 * pool (after accent and case normalisation).
 */
export function validateContent(input: unknown): Content {
  const problems: string[] = [];
  const root = record('content', input, problems);
  checkKeys('content', root, ROOT_KEYS, problems);

  const titlesIn = record('titles', root.titles, problems);
  checkKeys('titles', titlesIn, NOTIFICATION_CATEGORIES, problems);
  const messagesIn = record('messages', root.messages, problems);
  checkKeys('messages', messagesIn, NOTIFICATION_CATEGORIES, problems);
  const titles = {} as Record<NotificationCategory, string>;
  const messages = {} as Record<NotificationCategory, readonly string[]>;
  for (const category of NOTIFICATION_CATEGORIES) {
    titles[category] = checkText(`titles.${category}`, titlesIn[category], problems);
    messages[category] = checkPool(
      `messages.${category}`,
      messagesIn[category],
      { exactly: MESSAGES_PER_CATEGORY },
      problems,
    );
  }

  const linesIn = record('reactionLines', root.reactionLines, problems);
  checkKeys('reactionLines', linesIn, REACTION_IDS, problems);
  const reactionLines = {} as Record<ReactionId, readonly string[]>;
  for (const reaction of REACTION_IDS) {
    reactionLines[reaction] = checkPool(
      `reactionLines.${reaction}`,
      linesIn[reaction],
      { atLeast: MIN_LINES_PER_REACTION },
      problems,
    );
  }

  const fixedIn = record('fixedLines', root.fixedLines, problems);
  checkKeys('fixedLines', fixedIn, FIXED_LINE_KEYS, problems);
  const fixedLines = {} as FixedLines;
  for (const key of FIXED_LINE_KEYS) {
    fixedLines[key] = checkText(`fixedLines.${key}`, fixedIn[key], problems);
  }

  if (problems.length > 0) {
    throw new Error(
      `Invalid content (src/content/content.vi.json):\n  - ${problems.join('\n  - ')}`,
    );
  }
  return Object.freeze({
    titles: Object.freeze(titles),
    messages: Object.freeze(messages),
    reactionLines: Object.freeze(reactionLines),
    fixedLines: Object.freeze(fixedLines),
  });
}

const CONTENT = validateContent(data);

/** Exactly 50 messages per category; the owner's sentence is #1 (PROJECT AC2.2). */
export const MESSAGES: Messages = CONTENT.messages;
/** Notification title per category. */
export const NOTIFICATION_TITLES: NotificationTitles = CONTENT.titles;
/** At least 3 speech-bubble lines per reaction (PROJECT AC4.2). */
export const REACTION_LINES: ReactionLines = CONTENT.reactionLines;
/** The owner's lines for evening, night-chill and sleep, verbatim (PROJECT AC4.3). */
export const FIXED_LINES: FixedLines = CONTENT.fixedLines;

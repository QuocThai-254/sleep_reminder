import { describe, expect, it } from 'vitest';
import project from '../../docs/PROJECT.md?raw';
import { FIXED_LINES, MESSAGES } from '.';

/** First capture of `pattern` in docs/PROJECT.md. */
function fromProject(pattern: RegExp): string {
  const value = pattern.exec(project)?.[1];
  if (value === undefined) throw new Error(`Not found in docs/PROJECT.md: ${pattern.source}`);
  return value;
}

describe('owner sentences are verbatim (PROJECT AC2.2, AC4.3, ADR-009)', () => {
  it('message #1 of every category', () => {
    expect(MESSAGES.morning[0]).toBe(fromProject(/- morning: `([^`]+)`/));
    expect(MESSAGES.lunch[0]).toBe(fromProject(/- lunch: `([^`]+)`/));
    expect(MESSAGES.afternoon[0]).toBe(fromProject(/- afternoon: `([^`]+)`/));
  });

  it('the fixed scene lines', () => {
    expect(FIXED_LINES.evening).toBe(fromProject(/`evening` → `([^`]+)`/));
    expect(FIXED_LINES.nightChill).toBe(fromProject(/`night-chill` → `([^`]+)`/));
    expect(FIXED_LINES.sleep).toBe(fromProject(/`sleep` → `([^`]+)`/));
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBubble } from '.';

describe('createBubble', () => {
  let host: HTMLElement;
  const element = (): HTMLElement | null => host.querySelector('[data-testid="bubble"]');

  beforeEach(() => {
    vi.useFakeTimers();
    host = document.createElement('div');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a line, then hides it after the given time', () => {
    const bubble = createBubble(host);
    expect(element()?.hidden).toBe(true);
    bubble.say('zzzzzz', 1000);
    expect(element()?.hidden).toBe(false);
    expect(element()?.textContent).toBe('zzzzzz');
    vi.advanceTimersByTime(999);
    expect(element()?.hidden).toBe(false);
    vi.advanceTimersByTime(1);
    expect(element()?.hidden).toBe(true);
  });

  it('keeps short lines readable for at least 2.5 s by default', () => {
    createBubble(host).say('hi');
    vi.advanceTimersByTime(2499);
    expect(element()?.hidden).toBe(false);
    vi.advanceTimersByTime(1);
    expect(element()?.hidden).toBe(true);
  });

  it('replaces the current line and restarts the timer', () => {
    const bubble = createBubble(host);
    bubble.say('first', 1000);
    vi.advanceTimersByTime(800);
    bubble.say('second', 1000);
    vi.advanceTimersByTime(800);
    expect(element()?.textContent).toBe('second');
    expect(element()?.hidden).toBe(false);
    vi.advanceTimersByTime(200);
    expect(element()?.hidden).toBe(true);
  });

  it('renders markup as plain text and clears at once', () => {
    const bubble = createBubble(host);
    bubble.say('<b>hi</b>');
    expect(element()?.innerHTML).toBe('&lt;b&gt;hi&lt;/b&gt;');
    bubble.clear();
    expect(element()?.hidden).toBe(true);
  });
});

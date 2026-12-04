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

  it('marks the line as Vietnamese (QA-004)', () => {
    createBubble(host).say('có người thật kế bên ròi còn tìm tui chi pè');
    expect(element()?.closest('[lang]')?.getAttribute('lang')).toBe('vi');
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

  const rect = (left: number, top: number, width: number, height: number): DOMRect => ({
    left,
    top,
    width,
    height,
    x: left,
    y: top,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  });

  it('sits above the anchor with the tail pointing at it, inside the stage', () => {
    const head = document.createElement('div');
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 390, 844));
    vi.spyOn(head, 'getBoundingClientRect').mockReturnValue(rect(300, 400, 80, 60));
    const bubble = createBubble(host, { anchor: () => head });
    const node = element();
    if (!node) throw new Error('bubble expected');
    // jsdom has no layout: give the bubble its rendered size.
    Object.defineProperty(node, 'offsetWidth', { value: 200 });
    Object.defineProperty(node, 'offsetHeight', { value: 60 });
    bubble.say('hello');
    expect(node.classList.contains('is-anchored')).toBe(true);
    // Centred on the head (x 340) but kept 12 px inside the right edge: 390 - 12 - 200.
    expect(node.style.getPropertyValue('--sr-bubble-left')).toBe('178px');
    // 16 px gap above the head: 400 - 16 - 60.
    expect(node.style.getPropertyValue('--sr-bubble-top')).toBe('324px');
    // The tail still points at the head centre: 340 - 178.
    expect(node.style.getPropertyValue('--sr-bubble-tail-x')).toBe('162px');
  });

  it('falls back to the top centre when there is no anchor', () => {
    createBubble(host, { anchor: () => null }).say('hi');
    expect(element()?.classList.contains('is-anchored')).toBe(false);
  });
});

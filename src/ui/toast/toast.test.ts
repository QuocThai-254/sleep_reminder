import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_TOASTS, TOAST_EXIT_MS, TOAST_VISIBLE_MS, createToast } from '.';
import { setLocale } from '../../i18n';

describe('createToast', () => {
  let host: HTMLElement;
  const toasts = (): HTMLElement[] => [
    ...host.querySelectorAll<HTMLElement>('[data-testid="toast"]'),
  ];
  const titles = (): (string | null | undefined)[] =>
    toasts().map((t) => t.querySelector('.sr-toast__title')?.textContent);
  const pointer = (card: HTMLElement, type: string, x: number, y: number): void => {
    card.dispatchEvent(
      new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, bubbles: true }),
    );
  };
  const swipe = (card: HTMLElement, dx: number, dy: number): void => {
    pointer(card, 'pointerdown', 100, 100);
    pointer(card, 'pointermove', 100 + dx, 100 + dy);
    pointer(card, 'pointerup', 100 + dx, 100 + dy);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    host = document.createElement('div');
  });
  afterEach(() => {
    vi.useRealTimers();
    setLocale('en');
  });

  it('shows the app, the title and the full body like a phone notification', () => {
    createToast(host).show('Sleep Reminder', 'Bé bi cưng iu của anh ơi đặt đồ ăn nè');
    const [toast] = toasts();
    expect(toast?.querySelector('.sr-toast__icon svg')).not.toBeNull();
    expect(toast?.querySelector('.sr-toast__app')?.textContent).toBe('Sleep Reminder');
    expect(toast?.querySelector('.sr-toast__title')?.textContent).toBe('Sleep Reminder');
    expect(toast?.querySelector('.sr-toast__body')?.textContent).toBe(
      'Bé bi cưng iu của anh ơi đặt đồ ăn nè',
    );
  });

  it('marks the title and text as Vietnamese and the app name as English (QA-004)', () => {
    createToast(host).show('Tới giờ ăn trưa 🍱', 'Bé bi cưng iu của anh ơi đặt đồ ăn nè');
    const [toast] = toasts();
    const language = (selector: string): string | null | undefined =>
      toast?.querySelector(selector)?.closest('[lang]')?.getAttribute('lang');
    expect(language('.sr-toast__title')).toBe('vi');
    expect(language('.sr-toast__body')).toBe('vi');
    expect(language('.sr-toast__app')).toBe('en');
    // The time is chrome: it has no language of its own and follows the page's.
    expect(language('.sr-toast__time')).toBeUndefined();
  });

  it('shows the time in the UI language, also on cards already on screen', () => {
    const toast = createToast(host);
    toast.show('Tới giờ ăn trưa 🍱', 'Bé bi cưng iu của anh ơi đặt đồ ăn nè');
    const time = (): (string | null | undefined)[] =>
      toasts().map((card) => card.querySelector('.sr-toast__time')?.textContent);
    expect(time()).toEqual(['now']);
    setLocale('vi');
    toast.show('Chào buổi sáng', 'Dậy thôi nè');
    expect(time()).toEqual(['bây giờ', 'bây giờ']);
    setLocale('en');
    expect(time()).toEqual(['now', 'now']);
    expect(toasts()[0]?.querySelector('.sr-toast__title')?.textContent).toBe('Chào buổi sáng');
  });

  it('keeps the newest three on top', () => {
    const toast = createToast(host);
    for (const n of [1, 2, 3, 4]) toast.show(`T${n}`, `B${n}`);
    expect(MAX_TOASTS).toBe(3);
    expect(titles()).toEqual(['T4', 'T3', 'T2']);
  });

  it('dismisses on tap and by itself after a while', () => {
    const toast = createToast(host);
    toast.show('A', 'a');
    toast.show('B', 'b');
    toasts()[0]?.click();
    vi.advanceTimersByTime(TOAST_EXIT_MS);
    expect(titles()).toEqual(['A']);
    vi.advanceTimersByTime(TOAST_VISIBLE_MS + TOAST_EXIT_MS);
    expect(toasts()).toHaveLength(0);
  });

  it('swipes away sideways or upwards; a short drag snaps back', () => {
    const toast = createToast(host);
    for (const title of ['A', 'B', 'C']) toast.show(title, title);
    const [c, b, a] = toasts();
    if (!a || !b || !c) throw new Error('three toasts expected');
    swipe(c, 120, 5);
    swipe(b, -5, -60);
    swipe(a, 30, 0);
    expect(c.style.transform).toMatch(/^translateX\(\d+px\)$/);
    expect(b.style.transform).toBe('translateY(-130%)');
    expect(a.style.transform).toBe('');
    vi.advanceTimersByTime(TOAST_EXIT_MS);
    expect(titles()).toEqual(['A']);
  });

  it('does not dismiss by itself while held', () => {
    createToast(host).show('A', 'a');
    const [card] = toasts();
    if (!card) throw new Error('toast expected');
    pointer(card, 'pointerdown', 10, 10);
    vi.advanceTimersByTime(TOAST_VISIBLE_MS * 2);
    expect(toasts()).toHaveLength(1);
    pointer(card, 'pointerup', 10, 10);
    vi.advanceTimersByTime(TOAST_VISIBLE_MS + TOAST_EXIT_MS);
    expect(toasts()).toHaveLength(0);
  });
});

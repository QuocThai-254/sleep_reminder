import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_TOASTS, TOAST_VISIBLE_MS, createToast } from '.';

describe('createToast', () => {
  let host: HTMLElement;
  const toasts = (): HTMLElement[] => [
    ...host.querySelectorAll<HTMLElement>('[data-testid="toast"]'),
  ];

  beforeEach(() => {
    vi.useFakeTimers();
    host = document.createElement('div');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the title and the full body like a phone notification', () => {
    createToast(host).show('Sleep Reminder', 'Bé bi cưng iu của anh ơi đặt đồ ăn nè');
    const [toast] = toasts();
    expect(toast?.querySelector('.sr-toast__title')?.textContent).toBe('Sleep Reminder');
    expect(toast?.querySelector('.sr-toast__body')?.textContent).toBe(
      'Bé bi cưng iu của anh ơi đặt đồ ăn nè',
    );
  });

  it('keeps the newest three on top', () => {
    const toast = createToast(host);
    for (const n of [1, 2, 3, 4]) toast.show(`T${n}`, `B${n}`);
    expect(MAX_TOASTS).toBe(3);
    expect(toasts().map((t) => t.querySelector('.sr-toast__title')?.textContent)).toEqual([
      'T4',
      'T3',
      'T2',
    ]);
  });

  it('dismisses on tap and by itself after a while', () => {
    const toast = createToast(host);
    toast.show('A', 'a');
    toast.show('B', 'b');
    toasts()[0]?.click();
    expect(toasts()).toHaveLength(1);
    vi.advanceTimersByTime(TOAST_VISIBLE_MS);
    expect(toasts()).toHaveLength(0);
  });
});

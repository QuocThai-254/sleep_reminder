/**
 * Speech bubble (session 01): one short line at a time above the character.
 * Text goes through `textContent` only (ARCHITECTURE §10).
 */
import type { BubbleController } from '../../contracts';
import { TEST_IDS } from '../../contracts';
import './bubble.css';

const MIN_MS = 2500;
const MAX_MS = 7000;
const MS_PER_CHAR = 70;

/** Default display time: long enough to read `text`, between 2.5 s and 7 s. */
export function bubbleDuration(text: string): number {
  return Math.min(MAX_MS, Math.max(MIN_MS, [...text].length * MS_PER_CHAR));
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export function createBubble(host: HTMLElement): BubbleController {
  const bubble = document.createElement('div');
  bubble.className = 'sr-bubble';
  bubble.dataset.testid = TEST_IDS.bubble;
  bubble.setAttribute('role', 'status');
  bubble.setAttribute('aria-live', 'polite');
  bubble.hidden = true;
  host.append(bubble);

  let timer: number | undefined;
  const clear = (): void => {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
    bubble.hidden = true;
  };

  return {
    say(text, ms) {
      clear();
      bubble.textContent = text;
      bubble.hidden = false;
      if (typeof bubble.animate === 'function' && !prefersReducedMotion()) {
        bubble.animate(
          [
            { opacity: 0, transform: 'translateY(8px) scale(0.85)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      }
      timer = window.setTimeout(clear, ms ?? bubbleDuration(text));
    },
    clear,
  };
}

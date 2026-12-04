/**
 * Speech bubble (session 01): one short line at a time above the character's head, with the tail
 * pointing at it. Text goes through `textContent` only (ARCHITECTURE §10).
 */
import type { BubbleController } from '../../contracts';
import { TEST_IDS } from '../../contracts';
import './bubble.css';

const MIN_MS = 2500;
const MAX_MS = 7000;
const MS_PER_CHAR = 70;
/** Distance from the stage edges, in px. */
const EDGE = 12;
/** Gap between the tail tip and the top of the anchor, in px. */
const GAP = 16;
/** Keeps the tail clear of the rounded corners, in px from either side. */
const TAIL_INSET = 28;

export interface BubbleOptions {
  /** Element the tail points at (the character's head zone); without it the bubble sits top centre. */
  anchor?: () => Element | null;
}

/** Default display time: long enough to read `text`, between 2.5 s and 7 s. */
export function bubbleDuration(text: string): number {
  return Math.min(MAX_MS, Math.max(MIN_MS, [...text].length * MS_PER_CHAR));
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export function createBubble(host: HTMLElement, opts: BubbleOptions = {}): BubbleController {
  const bubble = document.createElement('div');
  bubble.className = 'sr-bubble';
  bubble.dataset.testid = TEST_IDS.bubble;
  bubble.setAttribute('role', 'status');
  bubble.setAttribute('aria-live', 'polite');
  // The character speaks Vietnamese (ADR-009) inside an English page: screen readers and line
  // breaking need the language (QA-004).
  bubble.lang = 'vi';
  bubble.hidden = true;
  host.append(bubble);

  let timer: number | undefined;
  const clear = (): void => {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
    bubble.hidden = true;
  };

  /** Puts the bubble above the anchor; CSS keeps it below the top labels and inside the stage. */
  const place = (): void => {
    const target = opts.anchor?.()?.getBoundingClientRect();
    const area = host.getBoundingClientRect();
    if (!target || target.width === 0 || target.height === 0 || area.width === 0) {
      bubble.classList.remove('is-anchored');
      return;
    }
    const width = bubble.offsetWidth;
    const centre = target.left + target.width / 2 - area.left;
    const left = clamp(centre - width / 2, EDGE, area.width - EDGE - width);
    const top = target.top - area.top - GAP - bubble.offsetHeight;
    bubble.classList.add('is-anchored');
    bubble.style.setProperty('--sr-bubble-left', `${Math.round(left)}px`);
    bubble.style.setProperty('--sr-bubble-top', `${Math.round(top)}px`);
    bubble.style.setProperty(
      '--sr-bubble-tail-x',
      `${Math.round(clamp(centre - left, TAIL_INSET, Math.max(TAIL_INSET, width - TAIL_INSET)))}px`,
    );
  };

  return {
    say(text, ms) {
      clear();
      bubble.textContent = text;
      bubble.hidden = false;
      place();
      if (typeof bubble.animate === 'function') {
        const reduced = prefersReducedMotion();
        bubble.animate(
          reduced
            ? [{ opacity: 0 }, { opacity: 1 }]
            : [
                { opacity: 0, transform: 'translateY(10px) scale(0.6)' },
                { opacity: 1, transform: 'translateY(0) scale(1.05)', offset: 0.6 },
                { opacity: 1, transform: 'none' },
              ],
          { duration: reduced ? 150 : 340, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      }
      timer = window.setTimeout(clear, ms ?? bubbleDuration(text));
    },
    clear,
  };
}

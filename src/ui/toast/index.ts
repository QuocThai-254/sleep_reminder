/**
 * In-app notification banner (session 01), shown for `sr:notify` events (ARCHITECTURE §5.1). It looks
 * like a phone notification card: app icon slot, app name and time, title and the full text. Newest on
 * top, at most three. Dismissed by a tap, a swipe left, right or up, or after 6 s (paused while held).
 */
import type { ToastController } from '../../contracts';
import { TEST_IDS } from '../../contracts';
import { followLocale } from '../../i18n';
import { t } from './strings';
import './toast.css';

export const TOAST_VISIBLE_MS = 6000;
/** Length of the leave animation; the card is removed afterwards. Matches --sr-duration-base. */
export const TOAST_EXIT_MS = 220;
export const MAX_TOASTS = 3;
const APP_NAME = 'Sleep Reminder';
const SVG_NS = 'http://www.w3.org/2000/svg';
/** Movement below this many px is a tap, not a swipe. */
const TAP_SLOP = 6;
/** A sideways swipe dismisses beyond this many px (or 30 % of the card width, if larger). */
const SWIPE_SIDE = 64;
/** An upward swipe dismisses beyond this many px. */
const SWIPE_UP = 40;

type Exit = 'left' | 'right' | 'up';

/** Placeholder until the app icon art exists: a crescent moon on the accent gradient. */
function appIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('aria-hidden', 'true');
  const moon = document.createElementNS(SVG_NS, 'path');
  moon.setAttribute('d', 'M13.5 3.5a6.5 6.5 0 1 0 3 11.9A7 7 0 0 1 13.5 3.5Z');
  svg.append(moon);
  return svg;
}

function text(tag: 'p' | 'span', className: string, value: string, lang?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = value;
  if (lang) node.lang = lang;
  return node;
}

function buildCard(title: string, body: string): HTMLElement {
  const card = document.createElement('div');
  card.className = 'sr-toast';
  card.dataset.testid = TEST_IDS.toast;
  card.setAttribute('role', 'status');
  const icon = document.createElement('div');
  icon.className = 'sr-toast__icon';
  icon.append(appIcon());
  const meta = document.createElement('p');
  meta.className = 'sr-toast__meta';
  // The app name is the English brand in both UI languages; the time follows the UI language.
  meta.append(
    text('span', 'sr-toast__app', APP_NAME, 'en'),
    text('span', 'sr-toast__time', t('now')),
  );
  const content = document.createElement('div');
  content.className = 'sr-toast__content';
  // Notification texts are the owner's Vietnamese content in both UI languages (ADR-009, QA-004).
  content.append(
    meta,
    text('p', 'sr-toast__title', title, 'vi'),
    text('p', 'sr-toast__body', body, 'vi'),
  );
  card.append(icon, content);
  return card;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/** Drag to follow the finger; release far enough to dismiss, otherwise snap back. */
function attachGestures(
  card: HTMLElement,
  on: { dismiss(exit: Exit): void; hold(): void; release(): void },
): void {
  let origin: { x: number; y: number; id: number } | null = null;
  let dx = 0;
  let dy = 0;
  let dragged = false;
  const snapBack = (): void => {
    card.classList.remove('is-dragging');
    card.style.removeProperty('transform');
    card.style.removeProperty('opacity');
    on.release();
  };

  card.addEventListener('pointerdown', (event) => {
    origin = { x: event.clientX, y: event.clientY, id: event.pointerId };
    dx = 0;
    dy = 0;
    dragged = false;
    card.setPointerCapture?.(event.pointerId);
    card.classList.add('is-dragging');
    on.hold();
  });
  card.addEventListener('pointermove', (event) => {
    if (!origin || event.pointerId !== origin.id) return;
    dx = event.clientX - origin.x;
    dy = event.clientY - origin.y;
    dragged ||= Math.hypot(dx, dy) > TAP_SLOP;
    if (Math.abs(dx) >= Math.abs(dy)) {
      card.style.transform = `translateX(${dx}px)`;
      card.style.opacity = String(Math.max(0.3, 1 - Math.abs(dx) / Math.max(card.offsetWidth, 1)));
    } else {
      card.style.transform = `translateY(${Math.min(0, dy)}px)`;
      card.style.removeProperty('opacity');
    }
  });
  card.addEventListener('pointerup', (event) => {
    if (!origin || event.pointerId !== origin.id) return;
    origin = null;
    const sideways = Math.abs(dx) >= Math.abs(dy);
    if (sideways && Math.abs(dx) > Math.max(SWIPE_SIDE, card.offsetWidth * 0.3)) {
      on.dismiss(dx > 0 ? 'right' : 'left');
    } else if (!sideways && dy < -SWIPE_UP) {
      on.dismiss('up');
    } else {
      snapBack();
    }
  });
  card.addEventListener('pointercancel', (event) => {
    if (!origin || event.pointerId !== origin.id) return;
    origin = null;
    snapBack();
  });
  // A tap (no drag) dismisses, like opening a notification.
  card.addEventListener('click', () => {
    if (!dragged) on.dismiss('up');
  });
}

export function createToast(host: HTMLElement): ToastController {
  const stack = document.createElement('div');
  stack.className = 'sr-toasts';
  stack.setAttribute('aria-live', 'polite');
  host.append(stack);
  // Cards on screen switch with the UI language like the rest of the chrome.
  followLocale(() => {
    for (const time of stack.querySelectorAll('.sr-toast__time')) time.textContent = t('now');
  });

  /** Drops the oldest cards beyond the limit at once (cards already leaving do not count). */
  const trim = (): void => {
    const shown = [...stack.children].filter((card) => !card.classList.contains('is-leaving'));
    for (const card of shown.slice(MAX_TOASTS)) card.remove();
  };

  return {
    show(title, body) {
      const card = buildCard(title, body);
      let timer: number | undefined;
      let leaving = false;
      const stop = (): void => {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = undefined;
      };
      const dismiss = (exit: Exit): void => {
        if (leaving) return;
        leaving = true;
        stop();
        card.classList.remove('is-dragging');
        card.classList.add('is-leaving');
        if (!prefersReducedMotion()) {
          const width = card.offsetWidth + 32;
          card.style.transform =
            exit === 'up'
              ? 'translateY(-130%)'
              : `translateX(${exit === 'right' ? width : -width}px)`;
        }
        card.style.opacity = '0';
        window.setTimeout(() => card.remove(), TOAST_EXIT_MS);
      };
      const start = (): void => {
        stop();
        timer = window.setTimeout(() => dismiss('up'), TOAST_VISIBLE_MS);
      };
      attachGestures(card, { dismiss, hold: stop, release: start });
      stack.prepend(card);
      trim();
      start();
    },
  };
}

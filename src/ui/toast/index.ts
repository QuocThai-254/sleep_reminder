/**
 * In-app notification banner (session 01), styled like a phone notification. Shown for `sr:notify`
 * events (ARCHITECTURE §5.1). Newest on top, at most three, each dismissed by a tap or after 6 s.
 */
import type { ToastController } from '../../contracts';
import { TEST_IDS } from '../../contracts';
import './toast.css';

export const TOAST_VISIBLE_MS = 6000;
export const MAX_TOASTS = 3;
const APP_NAME = 'Sleep Reminder';
const SVG_NS = 'http://www.w3.org/2000/svg';

function appIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('sr-toast__icon');
  const moon = document.createElementNS(SVG_NS, 'path');
  moon.setAttribute('d', 'M13.5 3.5a6.5 6.5 0 1 0 3 11.9A7 7 0 0 1 13.5 3.5Z');
  svg.append(moon);
  return svg;
}

function text(tag: 'p' | 'span', className: string, value: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = value;
  return node;
}

export function createToast(host: HTMLElement): ToastController {
  const stack = document.createElement('div');
  stack.className = 'sr-toasts';
  stack.setAttribute('aria-live', 'polite');
  host.append(stack);

  return {
    show(title, body) {
      const toast = document.createElement('div');
      toast.className = 'sr-toast';
      toast.dataset.testid = TEST_IDS.toast;
      toast.setAttribute('role', 'status');
      const header = document.createElement('div');
      header.className = 'sr-toast__app';
      header.append(
        appIcon(),
        text('span', 'sr-toast__app-name', APP_NAME),
        text('span', 'sr-toast__time', 'now'),
      );
      toast.append(header, text('p', 'sr-toast__title', title), text('p', 'sr-toast__body', body));

      const timer = window.setTimeout(() => toast.remove(), TOAST_VISIBLE_MS);
      toast.addEventListener('click', () => {
        window.clearTimeout(timer);
        toast.remove();
      });
      stack.prepend(toast);
      while (stack.childElementCount > MAX_TOASTS) stack.lastElementChild?.remove();
    },
  };
}

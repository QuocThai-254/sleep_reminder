/**
 * App shell (session 01): a 9:16 stage letterboxed inside the safe area, an overlay layer for the
 * bubble, toasts and sheets, and a toolbar for the action buttons.
 */
import type { ShellParts } from '../../contracts';
import { TEST_IDS } from '../../contracts';
import { followLocale } from '../../i18n';
import './shell.css';
import { t } from './strings';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** A fixed text, or one read again after every language change. */
export type LocalizedText = string | (() => string);

const reader = (text: LocalizedText): (() => string) =>
  typeof text === 'function' ? text : () => text;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

/** Builds the shell inside `root` (replacing its content). */
export function createShell(root: HTMLElement): ShellParts {
  const shell = element('div', 'sr-shell');
  const frame = element('main', 'sr-frame');
  frame.setAttribute('aria-label', 'Sleep Reminder');
  const stage = element('div', 'sr-stage');
  stage.dataset.testid = TEST_IDS.stage;
  const toolbar = element('nav', 'sr-toolbar');
  followLocale(() => {
    toolbar.setAttribute('aria-label', t('actions'));
  });
  const overlay = element('div', 'sr-overlay');
  frame.append(stage, toolbar, overlay);
  shell.append(frame);
  root.replaceChildren(shell);
  return { stage, overlay, toolbar };
}

/** Two-tone 24 × 24 icons: `body` shapes are filled pastel with an outline, `line` strokes only. */
type IconPart = { kind: 'body' | 'line' | 'accent'; d: string };
const ICONS = {
  wardrobe: [
    {
      kind: 'body',
      d: 'M8.6 3.6 4.2 6.1l1.7 4 2.3-1V20h7.6V9.1l2.3 1 1.7-4-4.4-2.5c-.6 1.5-1.9 2.4-3.4 2.4s-2.8-.9-3.4-2.4Z',
    },
    {
      kind: 'accent',
      d: 'M12 11.6c-.8-.9-2.3-.4-2 .8.2.8 2 2 2 2s1.8-1.2 2-2c.3-1.2-1.2-1.7-2-.8Z',
    },
  ],
  settings: [
    { kind: 'line', d: 'M4.5 8h15M4.5 16h15' },
    {
      kind: 'body',
      d: 'M9 5.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM15 13.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z',
    },
  ],
  close: [{ kind: 'line', d: 'M7 7l10 10M17 7 7 17' }],
} as const satisfies Record<string, readonly IconPart[]>;
export type IconName = keyof typeof ICONS;

export function createIcon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('sr-icon');
  for (const part of ICONS[name]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', part.d);
    path.classList.add(`sr-icon__${part.kind}`);
    svg.append(path);
  }
  return svg;
}

/** Pastel backgrounds of the toolbar buttons. */
export type ButtonTone = 'pink' | 'peach' | 'mint' | 'lavender';

/** Adds a round pastel icon button to the toolbar; a label function follows the UI language. */
export function addToolbarButton(
  toolbar: HTMLElement,
  opts: {
    testId: string;
    label: LocalizedText;
    icon: IconName;
    tone?: ButtonTone;
    onClick(): void;
  },
): HTMLButtonElement {
  const button = element('button', `sr-toolbar__button sr-toolbar__button--${opts.tone ?? 'pink'}`);
  button.type = 'button';
  button.dataset.testid = opts.testId;
  const label = reader(opts.label);
  followLocale(() => {
    button.setAttribute('aria-label', label());
    button.title = label();
  });
  button.append(createIcon(opts.icon));
  button.addEventListener('click', () => opts.onClick());
  toolbar.append(button);
  return button;
}

export interface SheetController {
  readonly element: HTMLElement;
  /** Content area. */
  readonly body: HTMLElement;
  open(): void;
  close(): void;
  isOpen(): boolean;
  destroy(): void;
}

/** Controls the Tab key can reach (the app uses no positive tabindex, so this is also tab order). */
const TABBABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/** Tabbable controls inside `container` that are shown (`checkVisibility` is missing in jsdom). */
function tabbables(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (node) =>
      !node.closest('[hidden], [inert]') &&
      (typeof node.checkVisibility !== 'function' ||
        node.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true })),
  );
}

/**
 * Modal bottom sheet in the overlay (wardrobe, settings, diary). Closes on backdrop, × or Escape. A
 * title function follows the UI language, like the close button's label.
 */
export function createSheet(
  host: HTMLElement,
  opts: { testId: string; title: LocalizedText; onClose?: () => void },
): SheetController {
  const root = element('div', 'sr-sheet');
  root.dataset.testid = opts.testId;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  // Focusable itself, so a tap on plain text inside the sheet keeps the focus in the dialog.
  root.tabIndex = -1;
  root.hidden = true;
  const backdrop = element('div', 'sr-sheet__backdrop');
  const panel = element('section', 'sr-sheet__panel');
  const header = element('header', 'sr-sheet__header');
  const title = element('h2', 'sr-sheet__title');
  const closeButton = element('button', 'sr-sheet__close');
  closeButton.type = 'button';
  closeButton.append(createIcon('close'));
  const body = element('div', 'sr-sheet__body');
  header.append(title, closeButton);
  panel.append(header, body);
  root.append(backdrop, panel);
  host.append(root);
  const titleText = reader(opts.title);
  const stopFollowing = followLocale((locale) => {
    const text = titleText();
    root.setAttribute('aria-label', text);
    title.textContent = text;
    closeButton.setAttribute('aria-label', t('close', { title: text.toLocaleLowerCase(locale) }));
  });

  /** The control that had the focus when the sheet opened; it gets the focus back on close. */
  let opener: HTMLElement | null = null;
  const close = (): void => {
    if (root.hidden) return;
    const focusWasInside = root.contains(document.activeElement);
    root.hidden = true;
    const target = opener;
    opener = null;
    if (target?.isConnected && (focusWasInside || document.activeElement === document.body)) {
      target.focus({ preventScroll: true });
    }
    opts.onClose?.();
  };
  backdrop.addEventListener('click', close);
  closeButton.addEventListener('click', close);
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    // Modal (QA-003): Tab and Shift+Tab cycle through the sheet's own controls and never reach the
    // toolbar or the stage behind it. Between the ends the browser moves the focus as usual.
    const items = tabbables(panel);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    const active = document.activeElement;
    const inList = items.some((item) => item === active);
    if (event.shiftKey ? !inList || active === first : !inList || active === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  });

  return {
    element: root,
    body,
    open() {
      if (root.hidden) {
        const active = document.activeElement;
        opener =
          active instanceof HTMLElement && active !== document.body && !root.contains(active)
            ? active
            : null;
      }
      root.hidden = false;
      closeButton.focus();
    },
    close,
    isOpen: () => !root.hidden,
    destroy() {
      stopFollowing();
      root.remove();
    },
  };
}

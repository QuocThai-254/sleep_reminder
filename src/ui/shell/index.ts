/**
 * App shell (session 01): a 9:16 stage letterboxed inside the safe area, an overlay layer for the
 * bubble, toasts and sheets, and a toolbar for the action buttons.
 */
import type { ShellParts } from '../../contracts';
import { TEST_IDS } from '../../contracts';
import './shell.css';

const SVG_NS = 'http://www.w3.org/2000/svg';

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
  toolbar.setAttribute('aria-label', 'Actions');
  const overlay = element('div', 'sr-overlay');
  frame.append(stage, toolbar, overlay);
  shell.append(frame);
  root.replaceChildren(shell);
  return { stage, overlay, toolbar };
}

/** Stroked 24 × 24 icons. */
const ICONS = {
  wardrobe: ['M9 3 4.5 5.5 3 10l3 1v9h12v-9l3-1-1.5-4.5L15 3c-.6 1.5-1.7 2.3-3 2.3S9.6 4.5 9 3Z'],
  settings: ['M4 7h9', 'M17 7h3', 'M15 5v4', 'M4 17h3', 'M11 17h9', 'M9 15v4'],
} as const;
export type IconName = keyof typeof ICONS;

export function createIcon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('sr-icon');
  for (const d of ICONS[name]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

/** Adds a round icon button to the toolbar. */
export function addToolbarButton(
  toolbar: HTMLElement,
  opts: { testId: string; label: string; icon: IconName; onClick(): void },
): HTMLButtonElement {
  const button = element('button', 'sr-toolbar__button');
  button.type = 'button';
  button.dataset.testid = opts.testId;
  button.setAttribute('aria-label', opts.label);
  button.title = opts.label;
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

/** Modal bottom sheet in the overlay (wardrobe, settings, diary). Closes on backdrop, × or Escape. */
export function createSheet(
  host: HTMLElement,
  opts: { testId: string; title: string; onClose?: () => void },
): SheetController {
  const root = element('div', 'sr-sheet');
  root.dataset.testid = opts.testId;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', opts.title);
  root.hidden = true;
  const backdrop = element('div', 'sr-sheet__backdrop');
  const panel = element('section', 'sr-sheet__panel');
  const header = element('header', 'sr-sheet__header');
  const title = element('h2', 'sr-sheet__title');
  title.textContent = opts.title;
  const closeButton = element('button', 'sr-sheet__close');
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', `Close ${opts.title.toLowerCase()}`);
  closeButton.textContent = '×';
  const body = element('div', 'sr-sheet__body');
  header.append(title, closeButton);
  panel.append(header, body);
  root.append(backdrop, panel);
  host.append(root);

  const close = (): void => {
    if (root.hidden) return;
    root.hidden = true;
    opts.onClose?.();
  };
  backdrop.addEventListener('click', close);
  closeButton.addEventListener('click', close);
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });

  return {
    element: root,
    body,
    open() {
      root.hidden = false;
      closeButton.focus();
    },
    close,
    isOpen: () => !root.hidden,
    destroy() {
      root.remove();
    },
  };
}

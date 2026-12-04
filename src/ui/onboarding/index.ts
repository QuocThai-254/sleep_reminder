/**
 * First-run flow (session 05; PROJECT AC10.1), shown once on Android: intro, notification permission,
 * exact-alarm check and a battery-optimisation tip. Resolves when the user finishes; never blocks the
 * app on a refused permission. The hidden sleep diary is deliberately not mentioned.
 * Keyboard (modal dialog): the focus moves to the primary button on every step and Tab cycles through
 * the dialog's buttons (QA-007, QA-008). Escape closes the dialog, as it closes the sheets: the rest of
 * the tour is skipped and nothing is requested (notifications can be allowed later in Settings).
 */
import type { Platform } from '../../contracts';
import './onboarding.css';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Two-tone 24 × 24 icons in the shell style (shell.css: sr-icon__body, __line, __accent), one per step. */
interface IconPart {
  kind: 'body' | 'line' | 'accent';
  d: string;
}
const HEART = (x: number, y: number): string =>
  `M${x} ${y - 1}c-.7-.8-2-.35-1.75.7.17.7 1.75 1.75 1.75 1.75s1.58-1.05 1.75-1.75c.25-1.05-1.05-1.5-1.75-.7Z`;
const ICONS = {
  moon: [
    { kind: 'body', d: 'M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.2 6.2 0 0 0 10.1 10.1Z' },
    { kind: 'accent', d: 'M17 3.5l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7Z' },
  ],
  bell: [
    { kind: 'body', d: 'M6.5 16v-5a5.5 5.5 0 0 1 11 0v5l1.5 2h-14Z' },
    { kind: 'line', d: 'M10 20.5a2 2 0 0 0 4 0' },
    { kind: 'accent', d: HEART(12, 12) },
  ],
  clock: [
    { kind: 'body', d: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z' },
    { kind: 'line', d: 'M12 9v4l2.5 1.5M4.5 3.5l-2 2M19.5 3.5l2 2' },
  ],
  battery: [
    {
      kind: 'body',
      d: 'M4 8h13a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 17 16H4a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 4 8Z',
    },
    { kind: 'line', d: 'M21 11v2' },
    { kind: 'accent', d: HEART(10.5, 12.6) },
  ],
} as const satisfies Record<string, readonly IconPart[]>;
type IconName = keyof typeof ICONS;

interface Step {
  icon: IconName;
  title: string;
  text: string;
  /** Prepares the step; returns the status line (or `null`) and the primary button label. */
  enter(): Promise<{ status: string | null; ok?: boolean; primary: string }>;
  /** Runs on the primary button; `true` moves to the next step. */
  primary?(): Promise<{ status: string | null; ok?: boolean; primary: string } | true>;
  secondary?: string;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('sr-icon');
  for (const part of ICONS[name]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', part.d);
    path.classList.add(`sr-icon__${part.kind}`);
    svg.append(path);
  }
  return svg;
}

function steps(platform: Platform): Step[] {
  const { notifier } = platform;
  const notificationsOn = { status: 'Notifications are on.', ok: true, primary: 'Next' };
  let asked = false;
  return [
    {
      icon: 'moon',
      title: 'Hi there!',
      text:
        'A tiny companion lives on this phone now. He dresses for the time of day, reacts when you ' +
        'poke him and sends a few sweet reminders.',
      enter: () => Promise.resolve({ status: null, primary: "Let's start" }),
    },
    {
      icon: 'bell',
      title: 'Reminders in the notification bar',
      text:
        'A good-morning note at 08:00, a lunch reminder at 11:00 and two little check-ins in the ' +
        'afternoon. Nothing at night.',
      secondary: 'Not now',
      async enter() {
        return (await notifier.permission()) === 'granted'
          ? notificationsOn
          : { status: null, primary: 'Allow notifications' };
      },
      async primary() {
        // Ask once; afterwards the button only moves on (a refused permission never blocks the app).
        if (asked || (await notifier.permission()) === 'granted') return true;
        asked = true;
        const state = await notifier.requestPermission();
        if (state === 'granted') return notificationsOn;
        return {
          status:
            'Notifications are off. Turn them on later in Android Settings › Apps › Sleep Reminder › Notifications.',
          ok: false,
          primary: 'Next',
        };
      },
    },
    {
      icon: 'clock',
      title: 'Right on time',
      text: 'Reminders are exact alarms, so they arrive at the right minute even while the phone sleeps.',
      async enter() {
        return (await notifier.exactAlarms()) === 'denied'
          ? {
              status:
                'Exact alarms are off on this phone, so reminders may come a few minutes late. Turn on Android ' +
                'Settings › Apps › Special app access › Alarms & reminders › Sleep Reminder.',
              ok: false,
              primary: 'Next',
            }
          : { status: 'Exact alarms are on.', ok: true, primary: 'Next' };
      },
    },
    {
      icon: 'battery',
      title: 'Keep them coming',
      text:
        'Some phones pause apps to save battery, which can delay reminders. If that happens, open ' +
        'Android Settings › Apps › Sleep Reminder › Battery and choose Unrestricted.',
      enter: () => Promise.resolve({ status: null, primary: 'Done' }),
    },
  ];
}

export function runOnboarding(host: HTMLElement, deps: { platform: Platform }): Promise<void> {
  return new Promise((resolve) => {
    const flow = steps(deps.platform);
    const root = element('div', 'sr-onb');
    root.dataset.testid = 'onboarding';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'sr-onb-title');
    // Focusable itself, so a tap on the card's text keeps the focus in the dialog (as in the sheets).
    root.tabIndex = -1;
    const card = element('section', 'sr-onb__card');
    const art = element('div', 'sr-onb__art');
    const title = element('h2', 'sr-onb__title');
    title.id = 'sr-onb-title';
    const text = element('p', 'sr-onb__text');
    const status = element('p', 'sr-onb__status');
    status.setAttribute('aria-live', 'polite');
    const actions = element('div', 'sr-onb__actions');
    const primary = element('button', 'sr-onb__primary');
    primary.type = 'button';
    primary.dataset.testid = 'onboarding-next';
    const secondary = element('button', 'sr-onb__secondary');
    secondary.type = 'button';
    secondary.dataset.testid = 'onboarding-skip';
    actions.append(primary, secondary);
    const dots = element('div', 'sr-onb__dots');
    dots.setAttribute('aria-hidden', 'true');
    const dotList = flow.map(() => dots.appendChild(element('span', 'sr-onb__dot')));
    card.append(art, title, text, status, actions, dots);
    root.append(card);
    /** The control that had the focus before the dialog; it gets the focus back at the end. */
    const before = document.activeElement;
    const opener = before instanceof HTMLElement && before !== document.body ? before : null;
    host.append(root);

    let index = -1;
    let busy = false;
    let finished = false;
    const setBusy = (value: boolean): void => {
      busy = value;
      // Not `disabled`: a disabled button cannot take the focus and drops it (QA-007).
      primary.setAttribute('aria-disabled', String(value));
    };
    const show = (state: { status: string | null; ok?: boolean; primary: string }): void => {
      status.textContent = state.status ?? '';
      status.hidden = state.status === null;
      status.dataset.ok = state.ok === false ? 'false' : 'true';
      primary.textContent = state.primary;
    };
    const finish = (): void => {
      if (finished) return;
      finished = true;
      const focusInside =
        root.contains(document.activeElement) || document.activeElement === document.body;
      root.remove();
      if (focusInside && opener?.isConnected) opener.focus({ preventScroll: true });
      resolve();
    };
    const go = async (next: number): Promise<void> => {
      if (finished) return;
      const step = flow[next];
      if (step === undefined) {
        finish();
        return;
      }
      index = next;
      // The focus must not vanish with a button this step hides ("Not now" before step 3).
      if (document.activeElement === secondary) primary.focus();
      root.dataset.step = String(next + 1);
      art.replaceChildren(icon(step.icon));
      title.textContent = step.title;
      text.textContent = step.text;
      secondary.textContent = step.secondary ?? '';
      secondary.hidden = step.secondary === undefined;
      dotList.forEach((dot, i) => dot.classList.toggle('sr-onb__dot--on', i === next));
      const state = await step.enter();
      if (finished) return;
      show(state);
      primary.focus();
    };
    const run = (action: () => Promise<void>): void => {
      if (busy || finished) return;
      setBusy(true);
      action()
        .catch((error: unknown) => {
          console.error('Sleep Reminder onboarding:', error);
          return go(index + 1);
        })
        .finally(() => setBusy(false));
    };

    root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finish();
        return;
      }
      if (event.key !== 'Tab') return;
      // Modal (QA-008): Tab and Shift+Tab cycle through the dialog's buttons and never reach the
      // toolbar or the debug panel behind it. Between the ends the browser moves the focus as usual.
      const items = [primary, secondary].filter((item) => !item.hidden);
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

    primary.addEventListener('click', () => {
      run(async () => {
        const step = flow[index];
        const result = step?.primary ? await step.primary() : true;
        if (result === true) await go(index + 1);
        else show(result);
      });
    });
    secondary.addEventListener('click', () => {
      run(() => go(index + 1));
    });
    run(() => go(0));
  });
}

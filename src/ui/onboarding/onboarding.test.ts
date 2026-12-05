import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NotifierPort, Platform, PermissionState } from '../../contracts';
import { setLocale } from '../../i18n';
import { runOnboarding } from './index';

function platformWith(state: {
  permission: PermissionState;
  grant: PermissionState;
  exact?: string;
}) {
  let permission = state.permission;
  const notifier = {
    kind: 'android',
    permission: vi.fn(() => Promise.resolve(permission)),
    requestPermission: vi.fn(() => {
      permission = state.grant;
      return Promise.resolve(permission);
    }),
    exactAlarms: vi.fn(() => Promise.resolve(state.exact ?? 'granted')),
    sync: vi.fn(),
    showNow: vi.fn(),
  };
  const platform = {
    kind: 'android',
    notifier: notifier as unknown as NotifierPort,
  } as unknown as Platform;
  return { platform, notifier };
}

afterEach(() => {
  setLocale('en');
  document.body.replaceChildren();
});

async function waitForStep(host: HTMLElement, step: number): Promise<HTMLElement> {
  await vi.waitFor(() => {
    const root = host.querySelector<HTMLElement>('[data-testid="onboarding"]');
    expect(root?.dataset.step).toBe(String(step));
    expect(
      root
        ?.querySelector<HTMLButtonElement>('[data-testid="onboarding-next"]')
        ?.getAttribute('aria-disabled'),
    ).toBe('false');
  });
  return host.querySelector<HTMLElement>('[data-testid="onboarding"]') as HTMLElement;
}

const button = (root: HTMLElement, testId: string): HTMLButtonElement =>
  root.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`) as HTMLButtonElement;

/** Dispatches a key on the focused element; returns whether the dialog cancelled the default. */
function press(key: string, shiftKey = false): boolean {
  const target = document.activeElement ?? document.body;
  const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('onboarding', () => {
  it('walks through intro, notifications, exact alarms and the battery tip, then goes away', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const { platform, notifier } = platformWith({ permission: 'prompt', grant: 'granted' });
    const done = vi.fn();
    void runOnboarding(host, { platform }).then(done);

    let root = await waitForStep(host, 1);
    expect(root.querySelector('h2')?.textContent).toBe('Hi there!');
    button(root, 'onboarding-next').click();

    root = await waitForStep(host, 2);
    expect(button(root, 'onboarding-next').textContent).toBe('Allow notifications');
    button(root, 'onboarding-next').click();
    await vi.waitFor(() =>
      expect(root.querySelector('.sr-onb__status')?.textContent).toBe('Notifications are on.'),
    );
    expect(notifier.requestPermission).toHaveBeenCalledTimes(1);
    button(root, 'onboarding-next').click();

    root = await waitForStep(host, 3);
    expect(root.querySelector('.sr-onb__status')?.textContent).toBe('Exact alarms are on.');
    button(root, 'onboarding-next').click();

    root = await waitForStep(host, 4);
    expect(button(root, 'onboarding-next').textContent).toBe('Done');
    button(root, 'onboarding-next').click();

    await vi.waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(host.querySelector('[data-testid="onboarding"]')).toBeNull();
  });

  it('asks for the permission once and moves on when it is refused', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const { platform, notifier } = platformWith({
      permission: 'prompt',
      grant: 'denied',
      exact: 'denied',
    });
    void runOnboarding(host, { platform });
    let root = await waitForStep(host, 1);
    button(root, 'onboarding-next').click();
    root = await waitForStep(host, 2);
    button(root, 'onboarding-next').click();
    await vi.waitFor(() =>
      expect(root.querySelector<HTMLElement>('.sr-onb__status')?.dataset.ok).toBe('false'),
    );
    button(root, 'onboarding-next').click();
    root = await waitForStep(host, 3);
    expect(notifier.requestPermission).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.sr-onb__status')?.textContent).toMatch(/Exact alarms are off/);
  });

  it('"Not now" skips the permission without asking', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const { platform, notifier } = platformWith({ permission: 'prompt', grant: 'granted' });
    void runOnboarding(host, { platform });
    let root = await waitForStep(host, 1);
    button(root, 'onboarding-next').click();
    root = await waitForStep(host, 2);
    button(root, 'onboarding-skip').click();
    await waitForStep(host, 3);
    expect(notifier.requestPermission).not.toHaveBeenCalled();
  });

  it('offers "Not now" only until notifications are on', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const { platform } = platformWith({ permission: 'prompt', grant: 'granted' });
    void runOnboarding(host, { platform });
    let root = await waitForStep(host, 1);
    button(root, 'onboarding-next').click();
    root = await waitForStep(host, 2);
    expect(button(root, 'onboarding-skip').hidden).toBe(false);

    button(root, 'onboarding-next').click();
    await vi.waitFor(() =>
      expect(root.querySelector('.sr-onb__status')?.textContent).toBe('Notifications are on.'),
    );
    expect(button(root, 'onboarding-skip').hidden).toBe(true);
    expect(document.activeElement).toBe(button(root, 'onboarding-next'));
  });

  it('shows no "Not now" when notifications were already on, or after a refusal', async () => {
    const allowed = document.createElement('div');
    document.body.append(allowed);
    void runOnboarding(allowed, {
      platform: platformWith({ permission: 'granted', grant: 'granted' }).platform,
    });
    let root = await waitForStep(allowed, 1);
    button(root, 'onboarding-next').click();
    root = await waitForStep(allowed, 2);
    expect(root.querySelector('.sr-onb__status')?.textContent).toBe('Notifications are on.');
    expect(button(root, 'onboarding-skip').hidden).toBe(true);
    root.remove();

    const refused = document.createElement('div');
    document.body.append(refused);
    void runOnboarding(refused, {
      platform: platformWith({ permission: 'prompt', grant: 'denied' }).platform,
    });
    root = await waitForStep(refused, 1);
    button(root, 'onboarding-next').click();
    root = await waitForStep(refused, 2);
    button(root, 'onboarding-next').click();
    await vi.waitFor(() =>
      expect(root.querySelector<HTMLElement>('.sr-onb__status')?.dataset.ok).toBe('false'),
    );
    expect(button(root, 'onboarding-skip').hidden).toBe(true);
    expect(button(root, 'onboarding-next').textContent).toBe('Next');
  });

  it('takes the focus when it opens and keeps it on every step (QA-007)', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const { platform } = platformWith({ permission: 'prompt', grant: 'granted' });
    void runOnboarding(host, { platform });

    let root = await waitForStep(host, 1);
    expect(document.activeElement).toBe(button(root, 'onboarding-next'));
    button(root, 'onboarding-next').click();
    root = await waitForStep(host, 2);
    expect(document.activeElement).toBe(button(root, 'onboarding-next'));
    // "Not now" is gone on step 3: the focus must not vanish with it.
    button(root, 'onboarding-skip').focus();
    button(root, 'onboarding-skip').click();
    root = await waitForStep(host, 3);
    expect(button(root, 'onboarding-skip').hidden).toBe(true);
    expect(document.activeElement).toBe(button(root, 'onboarding-next'));
  });

  it('keeps Tab and Shift+Tab on its own buttons (QA-008)', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const { platform } = platformWith({ permission: 'prompt', grant: 'granted' });
    void runOnboarding(host, { platform });

    let root = await waitForStep(host, 1);
    const next = button(root, 'onboarding-next');
    // One button: Tab and Shift+Tab stay on it.
    expect(press('Tab')).toBe(true);
    expect(document.activeElement).toBe(next);
    expect(press('Tab', true)).toBe(true);
    expect(document.activeElement).toBe(next);

    next.click();
    root = await waitForStep(host, 2);
    const skip = button(root, 'onboarding-skip');
    // Between the ends the browser moves on by itself; at the ends the dialog wraps around.
    expect(press('Tab')).toBe(false);
    skip.focus();
    expect(press('Tab')).toBe(true);
    expect(document.activeElement).toBe(next);
    expect(press('Tab', true)).toBe(true);
    expect(document.activeElement).toBe(skip);
    // From the dialog itself (a tap on its text), Tab goes to the first button.
    root.focus();
    expect(press('Tab')).toBe(true);
    expect(document.activeElement).toBe(next);
  });

  it('closes on Escape without asking for anything and gives the focus back', async () => {
    const opener = document.createElement('button');
    const host = document.createElement('div');
    document.body.append(opener, host);
    opener.focus();
    const { platform, notifier } = platformWith({ permission: 'prompt', grant: 'granted' });
    const done = vi.fn();
    void runOnboarding(host, { platform }).then(done);

    const root = await waitForStep(host, 1);
    button(root, 'onboarding-next').click();
    await waitForStep(host, 2);
    expect(press('Escape')).toBe(true);

    await vi.waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(host.querySelector('[data-testid="onboarding"]')).toBeNull();
    expect(notifier.requestPermission).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(opener);
  });

  it('follows the UI language, also for the state of the step on screen', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const { platform } = platformWith({ permission: 'prompt', grant: 'denied' });
    void runOnboarding(host, { platform });

    let root = await waitForStep(host, 1);
    setLocale('vi');
    expect(root.lang).toBe('vi');
    expect(root.querySelector('h2')?.textContent).toBe('Xin chào!');
    expect(button(root, 'onboarding-next').textContent).toBe('Bắt đầu thôi');
    button(root, 'onboarding-next').click();
    root = await waitForStep(host, 2);
    expect(button(root, 'onboarding-skip').textContent).toBe('Để sau');
    button(root, 'onboarding-next').click();
    await vi.waitFor(() =>
      expect(root.querySelector('.sr-onb__status')?.textContent).toMatch(/^Thông báo đang tắt/),
    );
    setLocale('en');
    expect(root.lang).toBe('en');
    expect(root.querySelector('.sr-onb__status')?.textContent).toMatch(/^Notifications are off/);
    expect(button(root, 'onboarding-next').textContent).toBe('Next');
  });

  it('stops following the UI language once it is closed', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const { platform } = platformWith({ permission: 'granted', grant: 'granted' });
    void runOnboarding(host, { platform });
    const root = await waitForStep(host, 1);
    expect(press('Escape')).toBe(true);
    setLocale('vi');
    expect(root.querySelector('h2')?.textContent).toBe('Hi there!');
  });
});

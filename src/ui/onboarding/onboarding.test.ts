import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NotifierPort, Platform, PermissionState } from '../../contracts';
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
  document.body.replaceChildren();
});

async function waitForStep(host: HTMLElement, step: number): Promise<HTMLElement> {
  await vi.waitFor(() => {
    const root = host.querySelector<HTMLElement>('[data-testid="onboarding"]');
    expect(root?.dataset.step).toBe(String(step));
    expect(
      root?.querySelector<HTMLButtonElement>('[data-testid="onboarding-next"]')?.disabled,
    ).toBe(false);
  });
  return host.querySelector<HTMLElement>('[data-testid="onboarding"]') as HTMLElement;
}

const button = (root: HTMLElement, testId: string): HTMLButtonElement =>
  root.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`) as HTMLButtonElement;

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
});

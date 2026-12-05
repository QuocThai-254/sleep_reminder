import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Platform, StoragePort } from '../../contracts';
import { setLocale } from '../../i18n';
import { mountDiary } from '../../ui/diary';
import { runOnboarding } from '../../ui/onboarding';
import { createSheet } from '../../ui/shell';
import { handleBack, registerBackButton, topmostModal } from './back';

afterEach(() => {
  setLocale('en');
  document.body.replaceChildren();
});

function host(): HTMLElement {
  const node = document.createElement('div');
  document.body.append(node);
  return node;
}

function sheet(testId: string) {
  return createSheet(host(), { testId, title: () => testId });
}

/** A toolbar button that opens a sheet and so gets the focus back when it closes. */
function opener(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  document.body.append(button);
  button.focus();
  return button;
}

function diaryPlatform(): Platform {
  const storage = {
    listSleepEntries: () => Promise.resolve([]),
    clearSleepEntries: () => Promise.resolve(),
  } as unknown as StoragePort;
  return { kind: 'android', storage } as unknown as Platform;
}

function onboardingPlatform(): Platform {
  const notifier = {
    kind: 'android',
    permission: () => Promise.resolve('prompt'),
    requestPermission: () => Promise.resolve('granted'),
    exactAlarms: () => Promise.resolve('granted'),
    sync: () => Promise.resolve({ scheduled: 0, cancelled: 0 }),
    showNow: () => Promise.resolve(),
  };
  return { kind: 'android', notifier } as unknown as Platform;
}

async function onboardingOnScreen(): Promise<{ root: HTMLElement; done: () => boolean }> {
  let finished = false;
  void runOnboarding(host(), { platform: onboardingPlatform() }).then(() => {
    finished = true;
  });
  await vi.waitFor(() => {
    const next = document.querySelector('[data-testid="onboarding-next"]');
    expect(next?.getAttribute('aria-disabled')).toBe('false');
  });
  const root = document.querySelector<HTMLElement>('[data-testid="onboarding"]') as HTMLElement;
  return { root, done: () => finished };
}

describe('Android Back', () => {
  it('leaves the app when no dialog is shown, though closed sheets stay in the DOM', () => {
    const wardrobe = sheet('wardrobe');
    const settings = sheet('settings');
    settings.open();
    settings.close();
    const leave = vi.fn();

    expect(topmostModal(document)).toBeNull();
    handleBack(document, leave);

    expect(leave).toHaveBeenCalledTimes(1);
    expect(wardrobe.isOpen()).toBe(false);
    expect(settings.isOpen()).toBe(false);
  });

  it('closes the open sheet like Escape and gives the focus back to its button', () => {
    const wardrobe = sheet('wardrobe');
    const settings = sheet('settings');
    const button = opener();
    settings.open();
    expect(settings.element.contains(document.activeElement)).toBe(true);
    const leave = vi.fn();

    handleBack(document, leave);

    expect(settings.isOpen()).toBe(false);
    expect(wardrobe.isOpen()).toBe(false);
    expect(document.activeElement).toBe(button);
    expect(leave).not.toHaveBeenCalled();
  });

  it('takes the diary back to Settings with its own back control, then closes Settings', async () => {
    const settings = sheet('settings');
    const diary = mountDiary(host(), { platform: diaryPlatform(), onBack: () => settings.open() });
    opener();
    settings.open();
    settings.close();
    diary.open();
    await vi.waitFor(() => expect(topmostModal(document)?.dataset.testid).toBe('diary'));
    const leave = vi.fn();

    handleBack(document, leave);
    expect(topmostModal(document)).toBe(settings.element);

    handleBack(document, leave);
    expect(topmostModal(document)).toBeNull();
    expect(leave).not.toHaveBeenCalled();

    handleBack(document, leave);
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('closes a diary without a way back like Escape', async () => {
    const diary = mountDiary(host(), { platform: diaryPlatform() });
    diary.open();
    await vi.waitFor(() => expect(topmostModal(document)?.dataset.testid).toBe('diary'));
    const leave = vi.fn();

    handleBack(document, leave);

    expect(topmostModal(document)).toBeNull();
    expect(leave).not.toHaveBeenCalled();
  });

  it('skips the first-run flow like Escape, even over an open sheet, one dialog per press', async () => {
    const settings = sheet('settings');
    settings.open();
    const { root, done } = await onboardingOnScreen();
    expect(topmostModal(document)).toBe(root);
    const leave = vi.fn();

    handleBack(document, leave);
    await vi.waitFor(() => expect(done()).toBe(true));
    expect(root.isConnected).toBe(false);
    expect(settings.isOpen()).toBe(true);

    handleBack(document, leave);
    expect(settings.isOpen()).toBe(false);
    expect(leave).not.toHaveBeenCalled();
  });

  it('registers on the App plugin: Back closes the dialog, or moves the app to the background', async () => {
    let onBack: (() => void) | undefined;
    const app = {
      addListener: vi.fn((eventName: 'backButton', listener: () => void) => {
        if (eventName === 'backButton') onBack = listener;
        return Promise.resolve({ remove: () => Promise.resolve() });
      }),
      minimizeApp: vi.fn(() => Promise.resolve()),
    };
    const settings = sheet('settings');
    registerBackButton(app, document);
    expect(app.addListener).toHaveBeenCalledWith('backButton', expect.any(Function));

    settings.open();
    onBack?.();
    expect(settings.isOpen()).toBe(false);
    expect(app.minimizeApp).not.toHaveBeenCalled();

    onBack?.();
    expect(app.minimizeApp).toHaveBeenCalledTimes(1);

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    app.minimizeApp.mockRejectedValueOnce(new Error('not available'));
    onBack?.();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
  });
});

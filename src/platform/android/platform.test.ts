import { beforeEach, describe, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({
  listeners: new Map<string, () => void>(),
  addListener: vi.fn(),
  minimizeApp: vi.fn(),
}));

vi.mock('@capacitor/app', () => ({ App: app }));
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: {} }));
vi.mock('@capacitor/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@capacitor/core')>()),
  registerPlugin: () => ({}),
}));
vi.mock('../storage', () => ({ createStorage: () => Promise.resolve({}) }));

const { createAndroidPlatform } = await import('./index');

beforeEach(() => {
  app.listeners.clear();
  app.addListener.mockImplementation((eventName: string, listener: () => void) => {
    app.listeners.set(eventName, listener);
    return Promise.resolve({ remove: () => Promise.resolve() });
  });
  app.minimizeApp.mockImplementation(() => Promise.resolve());
});

describe('Android platform', () => {
  it('handles Back: with no dialog open the app moves to the background', async () => {
    await createAndroidPlatform({ now: () => new Date(), haptics: () => undefined });
    const onBack = app.listeners.get('backButton');
    expect(onBack).toBeTypeOf('function');

    onBack?.();

    expect(app.minimizeApp).toHaveBeenCalledTimes(1);
  });
});

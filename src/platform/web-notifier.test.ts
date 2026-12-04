import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NotifyEventDetail, PlannedNotification } from '../contracts';
import { NOTIFY_EVENT } from '../contracts';
import { createWebNotifier, WEB_NOTIFIER_STATE_KEY } from './web-notifier';

const at = (hours: number, minutes: number, seconds = 0, day = 4): Date =>
  new Date(2026, 11, day, hours, minutes, seconds);

function item(id: number, when: Date, category: PlannedNotification['category'] = 'afternoon') {
  return {
    id,
    category,
    slot: 3,
    dayKey: '2026-12-04',
    at: when,
    title: `title ${id}`,
    body: `body ${id}`,
  } satisfies PlannedNotification;
}

const DAY_PLAN = [
  item(202612041, at(8, 0), 'morning'),
  item(202612042, at(11, 0), 'lunch'),
  item(202612043, at(13, 37)),
  item(202612044, at(16, 12)),
];

function memoryStore(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
  };
}

function setup(store = memoryStore()) {
  const toasts: NotifyEventDetail[] = [];
  const system = vi.fn((_title: string, _body: string, _tag: string) => Promise.resolve());
  const listener = (event: CustomEvent<NotifyEventDetail>): void => {
    toasts.push(event.detail);
  };
  window.addEventListener(NOTIFY_EVENT, listener);
  cleanups.push(() => window.removeEventListener(NOTIFY_EVENT, listener));
  const notifier = createWebNotifier({ store, showSystemNotification: system });
  return { notifier, toasts, system, store };
}

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

describe('web notifier', () => {
  it('showNow dispatches sr:notify and a system notification', async () => {
    const { notifier, toasts, system } = setup();
    await notifier.showNow({ title: 'T', body: 'B', category: 'lunch' });
    expect(toasts).toEqual([{ title: 'T', body: 'B', category: 'lunch' }]);
    expect(system).toHaveBeenCalledWith('T', 'B', 'sr-now-lunch');
  });

  it('fires an item that came due in the last minute when the page opens', async () => {
    const { notifier, toasts, system } = setup();
    await notifier.sync(DAY_PLAN);
    notifier.checkDue?.(at(11, 0, 59));
    expect(toasts.map((t) => t.body)).toEqual(['body 202612042']);
    expect(system).toHaveBeenCalledWith('title 202612042', 'body 202612042', 'sr-202612042');
    notifier.checkDue?.(at(11, 1, 30));
    expect(toasts).toHaveLength(1);
  });

  it('does not replay older items when the page opens', async () => {
    const { notifier, toasts } = setup();
    await notifier.sync(DAY_PLAN);
    notifier.checkDue?.(at(11, 1, 1));
    expect(toasts).toEqual([]);
  });

  it('waits for the first plan instead of using up the opening window', async () => {
    const { notifier, toasts } = setup();
    notifier.checkDue?.(at(11, 0, 1));
    await notifier.sync(DAY_PLAN);
    notifier.checkDue?.(at(11, 0, 2));
    expect(toasts.map((t) => t.category)).toEqual(['lunch']);
  });

  it('never skips or repeats an item at ×600 (a tick every 10 virtual minutes)', async () => {
    const { notifier, toasts } = setup();
    await notifier.sync(DAY_PLAN);
    for (let t = at(6, 0).getTime(); t <= at(20, 0).getTime(); t += 600_000 + 137) {
      notifier.checkDue?.(new Date(t));
    }
    expect(toasts.map((t) => t.body)).toEqual(DAY_PLAN.map((p) => p.body));
  });

  it('neither repeats nor skips across a reload', async () => {
    const store = memoryStore();
    const first = setup(store);
    await first.notifier.sync(DAY_PLAN);
    first.notifier.checkDue?.(at(11, 0, 30));
    first.notifier.checkDue?.(at(11, 50));
    expect(first.toasts).toHaveLength(1);
    expect(store.getItem(WEB_NOTIFIER_STATE_KEY)).toContain('202612042');

    // Reload at ×600: the clock moved on 30 virtual minutes past the afternoon item meanwhile.
    const second = setup(store);
    await second.notifier.sync(DAY_PLAN);
    second.notifier.checkDue?.(at(11, 0, 40));
    second.notifier.checkDue?.(at(14, 7));
    expect(second.toasts.map((t) => t.body)).toEqual(['body 202612043']);
  });

  it('does not replay the past after the clock moves back, but keeps the last minute', async () => {
    const { notifier, toasts } = setup();
    await notifier.sync(DAY_PLAN);
    notifier.checkDue?.(at(13, 0));
    notifier.checkDue?.(at(17, 0));
    expect(toasts).toHaveLength(2);
    notifier.checkDue?.(at(8, 0, 30));
    expect(toasts.map((t) => t.category)).toEqual(['afternoon', 'afternoon', 'morning']);
    notifier.checkDue?.(at(9, 0));
    expect(toasts).toHaveLength(3);
  });

  it('replays at most one day after a far jump', async () => {
    const { notifier, toasts } = setup();
    const plan = [item(1, at(11, 0, 0, 5)), item(2, at(11, 0, 0, 20)), item(3, at(16, 0, 0, 20))];
    await notifier.sync(plan);
    notifier.checkDue?.(at(10, 0, 0, 5));
    notifier.checkDue?.(at(12, 0, 0, 20));
    expect(toasts.map((t) => t.body)).toEqual(['body 2']);
  });

  it('sync reports scheduled and cancelled ids; removed items never fire', async () => {
    const { notifier, toasts } = setup();
    expect(await notifier.sync(DAY_PLAN)).toEqual({ scheduled: 4, cancelled: 0 });
    const withoutLunch = DAY_PLAN.filter((p) => p.category !== 'lunch');
    expect(await notifier.sync(withoutLunch)).toEqual({ scheduled: 0, cancelled: 1 });
    notifier.checkDue?.(at(11, 0, 10));
    expect(toasts).toEqual([]);
  });

  it('maps the browser permission and needs no exact alarms', async () => {
    const { notifier } = setup();
    vi.stubGlobal('Notification', undefined);
    expect(await notifier.permission()).toBe('denied');
    const fake = {
      permission: 'default' as NotificationPermission,
      requestPermission: vi.fn(() => {
        fake.permission = 'granted';
        return Promise.resolve(fake.permission);
      }),
    };
    vi.stubGlobal('Notification', fake);
    expect(await notifier.permission()).toBe('prompt');
    expect(await notifier.requestPermission()).toBe('granted');
    expect(await notifier.exactAlarms()).toBe('not-needed');
  });
});

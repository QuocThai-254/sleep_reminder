import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Platform, SleepLogEntry, StoragePort } from '../../contracts';
import { SLEEP_VALUE } from '../../contracts';
import { setLocale } from '../../i18n';
import { describeEntry, mountDiary } from './index';

function entry(night: string, at: string): SleepLogEntry {
  return {
    night,
    at,
    value: SLEEP_VALUE,
    source: 'usage-events',
    createdAt: '2026-12-05T00:30:00.000Z',
  };
}

function platformWith(initial: SleepLogEntry[]) {
  let entries = [...initial];
  const clear = vi.fn(() => {
    entries = [];
    return Promise.resolve();
  });
  const storage = {
    listSleepEntries: () =>
      Promise.resolve([...entries].sort((a, b) => b.night.localeCompare(a.night))),
    clearSleepEntries: clear,
  } as unknown as StoragePort;
  return { platform: { kind: 'web', storage } as unknown as Platform, clear };
}

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
afterEach(() => {
  setLocale('en');
  document.body.replaceChildren();
});

function mount(entries: SleepLogEntry[], onBack?: () => void) {
  const host = document.createElement('div');
  document.body.append(host);
  const { platform, clear } = platformWith(entries);
  const diary = mountDiary(host, { platform, onBack });
  const q = (testId: string): HTMLElement => {
    const node = host.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    if (!node) throw new Error(`missing ${testId}`);
    return node;
  };
  return { host, diary, clear, q };
}

describe('sleep diary viewer', () => {
  it('shows a friendly empty state', async () => {
    const { diary, q, host } = mount([]);
    diary.open();
    await settle();
    expect(q('diary').hidden).toBe(false);
    expect(host.querySelector('.sr-diary__empty')?.hasAttribute('hidden')).toBe(false);
    expect(q('diary-clear').hidden).toBe(true);
  });

  it('lists the nights newest first with date, time and "khò khò"', async () => {
    const { diary, q } = mount([
      entry('2026-12-02', '2026-12-02T23:41:10+07:00'),
      entry('2026-12-04', '2026-12-05T01:12:00+07:00'),
      entry('2026-12-03', '2026-12-04T00:05:00+07:00'),
    ]);
    diary.open();
    await settle();
    const rows = [...q('diary-list').querySelectorAll('li')];
    expect(rows.map((row) => row.dataset.night)).toEqual([
      '2026-12-04',
      '2026-12-03',
      '2026-12-02',
    ]);
    expect(rows[0]?.textContent).toBe('Saturday2026-12-0501:12khò khò');
    // The owner's Vietnamese word is marked as Vietnamese in the English UI too (QA-009).
    expect(rows[0]?.querySelector('.sr-diary__value')?.getAttribute('lang')).toBe('vi');
  });

  it('asks for a second tap before clearing everything', async () => {
    const { diary, q, clear } = mount([entry('2026-12-04', '2026-12-05T01:12:00+07:00')]);
    diary.open();
    await settle();
    q('diary-clear').click();
    await settle();
    expect(clear).not.toHaveBeenCalled();
    expect(q('diary-clear').textContent).toMatch(/again/);
    q('diary-clear').click();
    await settle();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(q('diary-list').children).toHaveLength(0);
  });

  it('goes back to settings', async () => {
    const onBack = vi.fn();
    const { diary, q, host } = mount([], onBack);
    diary.open();
    await settle();
    host.querySelector<HTMLButtonElement>('.sr-diary__back')?.click();
    expect(q('diary').hidden).toBe(true);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('describes an entry by its own local date and time', () => {
    expect(describeEntry(entry('2026-12-04', '2026-12-05T01:12:00+07:00'))).toEqual({
      date: '2026-12-05',
      weekday: 'Saturday',
      time: '01:12',
    });
    expect(describeEntry(entry('2026-12-04', '2026-12-05T01:12:00+07:00'), 'vi')).toEqual({
      date: '2026-12-05',
      weekday: 'Thứ Bảy',
      time: '01:12',
    });
  });

  it('follows the UI language while open and stops when destroyed', async () => {
    const { diary, q, host } = mount([entry('2026-12-04', '2026-12-05T01:12:00+07:00')], vi.fn());
    diary.open();
    await settle();
    q('diary-clear').click();
    setLocale('vi');
    expect(q('diary').getAttribute('aria-label')).toBe('Nhật ký ngủ');
    expect(q('diary').lang).toBe('vi');
    expect(host.querySelector('.sr-diary__back')?.textContent).toBe('‹ Cài đặt');
    expect(q('diary-clear').textContent).toBe('Chạm lần nữa để xóa hết các đêm');
    expect(q('diary-list').textContent).toBe('Thứ Bảy2026-12-0501:12khò khò');

    const intro = host.querySelector('.sr-diary__intro') as HTMLElement;
    diary.destroy();
    setLocale('en');
    expect(intro.textContent).toBe(
      'Giờ đặt điện thoại xuống đi ngủ mỗi đêm. Chỉ lưu trên điện thoại này.',
    );
  });
});

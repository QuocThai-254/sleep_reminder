import { describe, expect, it } from 'vitest';
import type { Clock, Platform, ScreenEvent, ScreenEventsPort, StoragePort } from '../contracts';
import { SLEEP_VALUE } from '../contracts';
import { createMemoryStorage } from './memory-storage';
import { BACKFILL_NIGHTS, runSleepDiary, toLocalIso } from './sleep-diary';
import { createWebNotifier } from './web-notifier';
import { createSyntheticScreenEvents } from './web-screen-events';

const local = (day: number, hours: number, minutes = 0, seconds = 0, month = 11): number =>
  new Date(2026, month, day, hours, minutes, seconds).getTime();

function clockAt(ms: number): Clock {
  return { now: () => new Date(ms), onJump: () => () => undefined };
}

function platform(
  screenEvents: ScreenEventsPort,
  storage: StoragePort = createMemoryStorage(),
): Platform {
  return {
    kind: 'web',
    storage,
    notifier: createWebNotifier({ store: null, showSystemNotification: () => Promise.resolve() }),
    screenEvents,
    haptics: () => undefined,
  };
}

/** One evening of use until `sleepAt` (minutes after 21:00 on `day`), then the next morning at 07:30. */
function night(day: number, sleepMinutesAfter21 = 130): ScreenEvent[] {
  const off = local(day, 21) + sleepMinutesAfter21 * 60_000;
  return [
    { type: 'screen-on', at: local(day, 21) },
    { type: 'unlock', at: local(day, 21, 0, 2) },
    { type: 'screen-off', at: off },
    { type: 'lock', at: off + 500 },
    { type: 'screen-on', at: local(day + 1, 7, 30) },
    { type: 'unlock', at: local(day + 1, 7, 30, 2) },
    { type: 'screen-off', at: local(day + 1, 7, 40) },
    { type: 'lock', at: local(day + 1, 7, 40, 1) },
  ];
}

function fallbackPort(marks: number[], granted = false): ScreenEventsPort {
  let pending = [...marks];
  return {
    status: () => Promise.resolve({ supported: true, granted }),
    openSettings: () => Promise.resolve(),
    query: () => Promise.resolve([]),
    consumeForegroundScreenOffs() {
      const taken = pending;
      pending = [];
      return Promise.resolve(taken);
    },
  };
}

describe('runSleepDiary with usage events (B)', () => {
  it('stores one "khò khò" entry with the local time of the onset, once', async () => {
    const events = createSyntheticScreenEvents(null);
    events.inject?.(night(3));
    const p = platform(events);
    const clock = clockAt(local(4, 10));
    expect(await runSleepDiary({ platform: p, clock })).toEqual({ added: 1 });
    expect(await p.storage.listSleepEntries()).toEqual([
      {
        night: '2026-12-03',
        at: toLocalIso(local(3, 23, 10)),
        value: SLEEP_VALUE,
        source: 'usage-events',
        createdAt: new Date(local(4, 10)).toISOString(),
      },
    ]);
    expect(await runSleepDiary({ platform: p, clock })).toEqual({ added: 0 });
    expect(await p.storage.listSleepEntries()).toHaveLength(1);
  });

  it(`backfills the last ${BACKFILL_NIGHTS} nights and keeps existing entries`, async () => {
    const events = createSyntheticScreenEvents(null);
    // Nights 2026-11-25 … 2026-12-03 (nine nights; day 0 is 2026-11-30), the last one ends this morning.
    for (let day = -5; day <= 3; day++) events.inject?.(night(day));
    const storage = createMemoryStorage();
    await storage.addSleepEntryIfAbsent({
      night: '2026-12-02',
      at: '2026-12-02T22:00:00+07:00',
      value: SLEEP_VALUE,
      source: 'foreground',
      createdAt: '2026-12-03T07:00:00.000Z',
    });
    const p = platform(events, storage);
    expect(await runSleepDiary({ platform: p, clock: clockAt(local(4, 10)) })).toEqual({
      added: 6,
    });
    const entries = await storage.listSleepEntries();
    expect(entries.map((e) => e.night)).toEqual([
      '2026-12-03',
      '2026-12-02',
      '2026-12-01',
      '2026-11-30',
      '2026-11-29',
      '2026-11-28',
      '2026-11-27',
    ]);
    expect(entries.find((e) => e.night === '2026-12-02')?.source).toBe('foreground');
  });

  it('adds nothing without events and drops foreground marks (B is authoritative)', async () => {
    const storage = createMemoryStorage();
    const p = platform(fallbackPort([local(4, 0, 30)], true), storage);
    expect(await runSleepDiary({ platform: p, clock: clockAt(local(4, 7, 30)) })).toEqual({
      added: 0,
    });
    expect(await storage.listSleepEntries()).toEqual([]);
    expect(await storage.takeSleepCandidates()).toEqual([]);
  });
});

describe('runSleepDiary fallback C (no usage access)', () => {
  it('commits a screen-off mark when she did not come back for 20 minutes and past 00:20', async () => {
    // onPause and onStop both record the same screen-off.
    const p = platform(fallbackPort([local(4, 0, 30), local(4, 0, 30) + 200]));
    expect(await runSleepDiary({ platform: p, clock: clockAt(local(4, 7, 30)) })).toEqual({
      added: 1,
    });
    expect(await p.storage.listSleepEntries()).toMatchObject([
      {
        night: '2026-12-03',
        at: toLocalIso(local(4, 0, 30)),
        source: 'foreground',
        value: SLEEP_VALUE,
      },
    ]);
  });

  it('drops a mark when she came back within 20 minutes or before 00:20', async () => {
    const quick = platform(fallbackPort([local(3, 23, 0)]));
    expect(await runSleepDiary({ platform: quick, clock: clockAt(local(3, 23, 10)) })).toEqual({
      added: 0,
    });
    expect(await runSleepDiary({ platform: quick, clock: clockAt(local(4, 7, 30)) })).toEqual({
      added: 0,
    });

    const early = platform(fallbackPort([local(3, 21, 0)]));
    expect(await runSleepDiary({ platform: early, clock: clockAt(local(3, 23, 0)) })).toEqual({
      added: 0,
    });
  });

  it('ignores marks outside the night window', async () => {
    const p = platform(fallbackPort([local(4, 15, 0)]));
    expect(await runSleepDiary({ platform: p, clock: clockAt(local(5, 7, 0)) })).toEqual({
      added: 0,
    });
  });
});

describe('runSleepDiary', () => {
  it('shares one pass between concurrent calls', async () => {
    const events = createSyntheticScreenEvents(null);
    events.inject?.(night(3));
    const p = platform(events);
    const clock = clockAt(local(4, 10));
    const first = runSleepDiary({ platform: p, clock });
    const second = runSleepDiary({ platform: p, clock });
    expect(second).toBe(first);
    expect(await first).toEqual({ added: 1 });
  });

  it('formats local ISO times with seconds and the UTC offset', () => {
    const ms = local(5, 1, 12, 34);
    const iso = toLocalIso(ms);
    expect(iso).toMatch(/^2026-12-05T01:12:34[+-]\d{2}:\d{2}$/);
    expect(Date.parse(iso)).toBe(ms);
  });
});

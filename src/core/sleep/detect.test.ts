import { describe, expect, it } from 'vitest';
import type { ScreenEvent, ScreenEventType } from '../../contracts';
import { detectSleepOnset, latestNight, nightOf, nightWindow, previousNight } from './index';

const NIGHT = '2026-12-04';

/** Local time of night 2026-12-04: `HH:MM[:SS]` from 12:00 is on Dec 4, before 12:00 on Dec 5. */
function T(time: string): number {
  const [hours = 0, minutes = 0, seconds = 0] = time.split(':').map(Number);
  return new Date(2026, 11, hours >= 12 ? 4 : 5, hours, minutes, seconds).getTime();
}

const ev = (type: ScreenEventType, at: number): ScreenEvent => ({ type, at });

/** A real use with a lock screen: screen on, unlock 2 s later, … screen off, keyguard shown. */
function use(from: string, to: string): ScreenEvent[] {
  return [
    ev('screen-on', T(from)),
    ev('unlock', T(from) + 2000),
    ev('screen-off', T(to)),
    ev('lock', T(to) + 500),
  ];
}

/** A notification lights the locked screen for `seconds` (no unlock). */
function wake(at: string, seconds = 8): ScreenEvent[] {
  return [ev('screen-on', T(at)), ev('screen-off', T(at) + seconds * 1000)];
}

/** A screen-on period on a phone without a lock screen (no keyguard events at all). */
function screen(from: string, to: string): ScreenEvent[] {
  return [ev('screen-on', T(from)), ev('screen-off', T(to))];
}

const MORNING = use('07:30', '07:40');
const LATER = T('10:00');

function detect(events: ScreenEvent[], now = LATER): number | null {
  return detectSleepOnset(events, NIGHT, now);
}

describe('nightWindow', () => {
  it('spans 18:00 on the evening date to 00:20 and 08:00 on the next day', () => {
    expect(nightWindow(NIGHT)).toEqual({
      earliest: new Date(2026, 11, 4, 18, 0).getTime(),
      anchor: new Date(2026, 11, 5, 0, 20).getTime(),
      end: new Date(2026, 11, 5, 8, 0).getTime(),
    });
  });

  it('rolls over months and years and honours the config', () => {
    const bounds = nightWindow('2026-12-31', { earliest: '20:30', anchor: '01:00', end: '09:15' });
    expect(bounds).toEqual({
      earliest: new Date(2026, 11, 31, 20, 30).getTime(),
      anchor: new Date(2027, 0, 1, 1, 0).getTime(),
      end: new Date(2027, 0, 1, 9, 15).getTime(),
    });
  });

  it('rejects malformed keys and times', () => {
    expect(() => nightWindow('2026-12-4')).toThrow(RangeError);
    expect(() => nightWindow(NIGHT, { anchor: '0:20' })).toThrow(RangeError);
  });
});

describe('night helpers', () => {
  it('nightOf maps an instant to the night whose window contains it', () => {
    expect(nightOf(T('18:00'))).toBe(NIGHT);
    expect(nightOf(T('23:59'))).toBe(NIGHT);
    expect(nightOf(T('00:10'))).toBe(NIGHT);
    expect(nightOf(T('07:59:59'))).toBe(NIGHT);
    expect(nightOf(T('08:00'))).toBeNull();
    expect(nightOf(T('17:59'))).toBeNull();
  });

  it('latestNight is the night that started most recently', () => {
    expect(latestNight(T('03:00'))).toBe(NIGHT);
    expect(latestNight(T('11:00'))).toBe(NIGHT);
    expect(latestNight(T('17:59'))).toBe('2026-12-03');
    expect(latestNight(T('18:00'))).toBe(NIGHT);
  });

  it('previousNight steps back over month and year boundaries', () => {
    expect(previousNight('2027-01-01')).toBe('2026-12-31');
    expect(previousNight('2026-03-01', 7)).toBe('2026-02-22');
  });
});

describe('detectSleepOnset (PROJECT AC7.6)', () => {
  it('logs the real start of the stretch when she was already asleep before 00:20', () => {
    expect(detect([...use('21:00', '23:10'), ...MORNING])).toBe(T('23:10'));
  });

  it('ignores a short break before 00:20 when she is back on the phone past 00:20', () => {
    // Shower 21:30–22:10 (40 min, but over before 00:20), phone until 00:40, then asleep.
    const events = [...use('20:00', '21:30'), ...use('22:10', '00:40'), ...MORNING];
    expect(detect(events)).toBe(T('00:40'));
  });

  it('logs the end of a session that spans 00:20', () => {
    expect(detect([...use('23:50', '00:45'), ...MORNING])).toBe(T('00:45'));
  });

  it('skips a stretch shorter than 20 minutes', () => {
    const events = [...use('23:00', '00:30'), ...use('00:49', '01:10'), ...MORNING];
    expect(detect(events)).toBe(T('01:10'));
  });

  it('counts a stretch of exactly 20 minutes but not 19:59', () => {
    const backAt = (time: string): ScreenEvent[] => [
      ...use('23:00', '00:30'),
      ev('screen-on', T(time) - 1000),
      ev('unlock', T(time)),
      ev('screen-off', T('01:10')),
      ...MORNING,
    ];
    expect(detect(backAt('00:50:00'))).toBe(T('00:30'));
    expect(detect(backAt('00:49:59'))).toBe(T('01:10'));
  });

  it('never counts notification wake-ups (screen on without an unlock) as use', () => {
    const events = [
      ...use('22:00', '00:30'),
      ...wake('01:00'),
      ...wake('02:30', 90),
      ...wake('05:00'),
      ...MORNING,
    ];
    expect(detect(events)).toBe(T('00:30'));
  });

  it('handles a phone without a lock screen: only screen-on periods of 30 s or more are use', () => {
    // 22:00–00:10 use; a 29 s notification wake at 00:20 does not end the stretch.
    expect(
      detect([
        ...screen('22:00', '00:10'),
        ...screen('00:20', '00:20:29'),
        ...screen('07:30', '07:50'),
      ]),
    ).toBe(T('00:10'));
    // A 60 s look at 00:20 is use: the stretch from 00:10 is too short, sleep starts at 00:21.
    expect(
      detect([
        ...screen('22:00', '00:10'),
        ...screen('00:20', '00:21'),
        ...screen('07:30', '07:50'),
      ]),
    ).toBe(T('00:21'));
  });

  it('treats powering off as the end of use', () => {
    const events = [
      ev('screen-on', T('23:00')),
      ev('unlock', T('23:00:02')),
      ev('shutdown', T('23:30')),
      ev('startup', T('07:00')),
      ev('screen-on', T('07:00:30')),
      ev('unlock', T('07:01')),
    ];
    expect(detect(events)).toBe(T('23:30'));
  });

  it('with several sessions, the first qualifying stretch wins', () => {
    // Gaps of 10, 15 and 10 minutes, then 35 minutes that cross 00:20.
    const events = [
      ...use('21:00', '21:40'),
      ...use('21:50', '22:30'),
      ...use('22:45', '23:20'),
      ...use('23:30', '00:05'),
      ...use('00:40', '00:55'),
      ...use('01:05', '01:15'),
      ...MORNING,
    ];
    expect(detect(events)).toBe(T('00:05'));
  });

  it('with several short gaps, logs the first stretch of 20 minutes or more', () => {
    const events = [
      ...use('22:00', '23:00'),
      ...use('23:10', '23:50'),
      ...use('00:05', '00:50'),
      ...use('01:00', '01:30'),
      ...MORNING,
    ];
    expect(detect(events)).toBe(T('01:30'));
  });

  it('logs nothing for a night without use', () => {
    expect(detect([])).toBeNull();
    expect(detect([...wake('22:00'), ...wake('02:00')])).toBeNull();
  });

  it('logs nothing for a phone untouched since the afternoon', () => {
    expect(
      detect([
        ...use('15:00', '16:00'),
        ...wake('20:00'),
        ...wake('23:00'),
        ...use('08:30', '08:40'),
      ]),
    ).toBeNull();
    // A quick check before 08:00 after the untouched night is not a sleep onset either.
    expect(
      detect([...use('15:00', '16:00'), ...use('07:35', '07:45'), ...use('09:00', '09:10')]),
    ).toBeNull();
  });

  it('logs nothing when she uses the phone all night until 08:00', () => {
    const events: ScreenEvent[] = [];
    // 30-minute sessions with 10-minute gaps from 20:00 until 08:30.
    for (let start = T('20:00'); start <= T('08:00'); start += 40 * 60_000) {
      events.push(
        ev('screen-on', start),
        ev('unlock', start + 1000),
        ev('screen-off', start + 30 * 60_000),
        ev('lock', start + 30 * 60_000 + 500),
      );
    }
    events.push(...use('09:30', '09:40'));
    expect(detect(events)).toBeNull();
  });
});

describe('detectSleepOnset (ARCHITECTURE §7.4 examples and edges)', () => {
  it('phone down 00:10, unlocked 00:25, then asleep from 00:50 → 00:50', () => {
    expect(detect([...use('22:00', '00:10'), ...use('00:25', '00:50'), ...MORNING])).toBe(
      T('00:50'),
    );
  });

  it('a break of 20 minutes or more that is still going on at 00:20 counts, even if she uses the phone later', () => {
    expect(detect([...use('22:00', '00:00'), ...use('00:25', '00:50'), ...MORNING])).toBe(
      T('00:00'),
    );
  });

  it('never logs a stretch that began before 18:00, and logs one that begins at 18:00', () => {
    expect(detect([...use('12:00', '17:30'), ...MORNING])).toBeNull();
    expect(detect([...use('12:00', '18:00'), ...MORNING])).toBe(T('18:00'));
  });

  it('never logs a stretch that starts at 08:00 or later', () => {
    expect(detect([...use('20:00', '08:00'), ...use('09:00', '09:10')])).toBeNull();
    expect(detect([...use('20:00', '07:59'), ...use('09:00', '09:10')])).toBe(T('07:59'));
  });

  it('is undecided while the current stretch has not reached 00:20 or 20 minutes', () => {
    const evening = use('21:00', '23:10');
    expect(detect(evening, T('23:50'))).toBeNull();
    expect(detect(evening, T('00:21'))).toBe(T('23:10'));

    const late = [...use('22:00', '00:30'), ...use('00:35', '00:40')];
    expect(detect(late, T('00:59'))).toBeNull();
    expect(detect(late, T('01:00'))).toBe(T('00:40'));
  });

  it('ignores events after now and accepts unsorted input', () => {
    const events = [...use('21:00', '23:10'), ...MORNING];
    expect(detect(events, T('00:10'))).toBeNull();
    expect(detect([...events].reverse())).toBe(T('23:10'));
  });

  it('counts a short session whose unlock was logged just before the screen came on', () => {
    // Fingerprint wake-and-unlock: KEYGUARD_HIDDEN precedes SCREEN_INTERACTIVE.
    const events = [
      ...use('20:00', '23:00'),
      ev('unlock', T('23:30')),
      ev('screen-on', T('23:30') + 40),
      ev('screen-off', T('23:30:10')),
      ev('lock', T('23:30:10') + 300),
      ...MORNING,
    ];
    expect(detect(events)).toBe(T('23:30:10'));
  });

  it('counts using the phone again within the lock delay after a screen timeout', () => {
    // The screen times out at 23:00 but the keyguard is shown only 5 s later; she taps the screen
    // after 3 s (no unlock needed) and reads until 00:30.
    const events = [
      ev('screen-on', T('20:00')),
      ev('unlock', T('20:00:02')),
      ev('screen-off', T('23:00')),
      ev('screen-on', T('23:00:03')),
      ev('screen-off', T('00:30')),
      ev('lock', T('00:30:05')),
      ...MORNING,
    ];
    expect(detect(events)).toBe(T('00:30'));
  });

  it('works on data that spans several nights', () => {
    const previous = (time: string): number => T(time) - 24 * 3_600_000;
    const events = [
      ev('screen-on', previous('22:00')),
      ev('unlock', previous('22:00:02')),
      ev('screen-off', previous('23:45')),
      ev('lock', previous('23:45:01')),
      ...use('07:00', '07:10').map((e) => ({ ...e, at: e.at - 24 * 3_600_000 })),
      ...use('21:00', '23:10'),
      ...MORNING,
    ];
    expect(detectSleepOnset(events, '2026-12-03', LATER)).toBe(previous('23:45'));
    expect(detectSleepOnset(events, NIGHT, LATER)).toBe(T('23:10'));
  });

  it('honours a custom quiet period', () => {
    const events = [...use('22:00', '00:30'), ...use('00:55', '01:30'), ...MORNING];
    expect(detect(events)).toBe(T('00:30'));
    expect(detectSleepOnset(events, NIGHT, LATER, { quietMinutes: 30 })).toBe(T('01:30'));
  });
});

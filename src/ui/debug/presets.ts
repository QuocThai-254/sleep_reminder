/**
 * Synthetic screen events for the sleep diary (debug panel, web preview only). Each preset is one night
 * of PROJECT AC7.6 written as phone sessions; `presetEvents` turns it into the events of a given night.
 */
import type { DayKey, ScreenEvent, ScreenEventType } from '../../contracts';
import { addDays, atLocal, dayKeyOf, minuteOfDay } from '../../core';

/** `E` = the evening date of the night, `M` = the next morning, then `HH:MM` or `HH:MM:SS`. */
type At = `${'E' | 'M'}${string}`;

type Step =
  /** Unlocked use: screen on and unlock, then screen off and lock. */
  | { use: [At, At] }
  /** Notification wake-up: the screen lights up for a few seconds without an unlock. */
  | { peek: At; seconds: number }
  /** Screen on and off on a phone without a lock screen (no lock or unlock events at all). */
  | { screen: [At, At] }
  /** Unlocked use that ends with the phone powered off, then powered on again. */
  | { useUntilShutdown: [At, At] };

export interface SleepPreset {
  id: string;
  label: string;
  /** What the diary should log for that night: `HH:MM`, or `null` for nothing (ARCHITECTURE §7.4). */
  expected: string | null;
  steps: readonly Step[];
}

/** Unlocked sessions of 15 minutes every 25 minutes from 21:00 until 08:05: never a 20-minute break. */
const allNight: Step[] = Array.from({ length: 27 }, (_, i) => {
  const start = 21 * 60 + i * 25;
  const clock = (minute: number): At => {
    const day = minute >= 24 * 60 ? 'M' : 'E';
    const m = minute % (24 * 60);
    return `${day}${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  return { use: [clock(start), clock(start + 15)] };
});

export const SLEEP_PRESETS: readonly SleepPreset[] = [
  {
    id: 'asleep-2310',
    label: 'Asleep 23:10',
    expected: '23:10',
    steps: [{ use: ['E20:30', 'E23:10'] }, { use: ['M07:40', 'M07:55'] }],
  },
  {
    id: 'shower-then-0040',
    label: 'Shower break, asleep 00:40',
    expected: '00:40',
    steps: [
      { use: ['E21:00', 'E21:30'] },
      { use: ['E22:10', 'M00:40'] },
      { use: ['M07:30', 'M07:45'] },
    ],
  },
  {
    id: 'asleep-2330-notifications',
    label: 'Asleep 23:30 + notification wake-ups',
    expected: '23:30',
    steps: [
      { use: ['E22:00', 'E23:30'] },
      { peek: 'M01:15', seconds: 10 },
      { peek: 'M03:40', seconds: 8 },
      { use: ['M07:45', 'M08:00'] },
    ],
  },
  {
    id: 'notifications-only',
    label: 'Notification wake-ups only',
    expected: null,
    steps: [
      { use: ['E16:30', 'E17:00'] },
      { peek: 'E22:15', seconds: 10 },
      { peek: 'M00:30', seconds: 12 },
      { peek: 'M02:10', seconds: 9 },
      { peek: 'M06:50', seconds: 10 },
    ],
  },
  {
    id: 'untouched-1600',
    label: 'Untouched since 16:00',
    expected: null,
    steps: [{ use: ['E15:30', 'E16:00'] }, { use: ['M08:30', 'M08:45'] }],
  },
  { id: 'used-all-night', label: 'Used all night', expected: null, steps: allNight },
  {
    id: 'power-off-0050',
    label: 'Powered off 00:50',
    expected: '00:50',
    steps: [{ useUntilShutdown: ['E21:00', 'M00:50'] }, { use: ['M07:30', 'M07:45'] }],
  },
  {
    id: 'no-lock-2345',
    label: 'No lock screen, asleep 23:45',
    expected: '23:45',
    steps: [
      { screen: ['E21:00', 'E21:40'] },
      { screen: ['E22:00', 'E23:45'] },
      { peek: 'M02:00', seconds: 10 },
      { screen: ['M07:30', 'M07:45'] },
    ],
  },
];

/** Epoch ms of `at` for the night whose evening date is `night`. */
function instant(night: DayKey, at: At): number {
  const match = /^([EM])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(at);
  if (!match) throw new RangeError(`Bad preset time "${at}".`);
  const day = match[1] === 'M' ? addDays(night, 1) : night;
  const date = atLocal(day, Number(match[2]) * 60 + Number(match[3]));
  return date.getTime() + Number(match[4] ?? 0) * 1000;
}

/** The events of `preset` for the night `night` (evening date), sorted by time. */
export function presetEvents(preset: SleepPreset, night: DayKey): ScreenEvent[] {
  const events: ScreenEvent[] = [];
  const add = (type: ScreenEventType, at: number): void => {
    events.push({ type, at });
  };
  for (const step of preset.steps) {
    if ('use' in step) {
      const [from, to] = step.use.map((at) => instant(night, at)) as [number, number];
      add('screen-on', from);
      add('unlock', from + 2000);
      add('screen-off', to);
      add('lock', to + 1000);
    } else if ('peek' in step) {
      const at = instant(night, step.peek);
      add('screen-on', at);
      add('screen-off', at + step.seconds * 1000);
    } else if ('screen' in step) {
      const [from, to] = step.screen.map((at) => instant(night, at)) as [number, number];
      add('screen-on', from);
      add('screen-off', to);
    } else {
      const [from, to] = step.useUntilShutdown.map((at) => instant(night, at)) as [number, number];
      add('screen-on', from);
      add('unlock', from + 2000);
      add('shutdown', to);
      add('startup', to + 6 * 60 * 60_000);
    }
  }
  return events.sort((a, b) => a.at - b.at);
}

/**
 * The most recent night whose window (18:00 → 08:00) has ended at `now`: yesterday's evening after
 * 08:00, otherwise the evening before.
 */
export function diaryNightFor(now: Date): DayKey {
  return addDays(dayKeyOf(now), minuteOfDay(now) >= 8 * 60 ? -1 : -2);
}

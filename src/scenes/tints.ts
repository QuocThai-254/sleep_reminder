/**
 * Light that changes inside a scene with the real time (session 03): dawn in the dark bedroom window,
 * the morning haze lifting on the street, the golden hour before 18:00, dusk at the night stall and a
 * dimmer lamp late at night. Each tint is a static gradient layer whose opacity follows the clock.
 */
import type { BackgroundId } from './backgrounds';

/** `[minute after local midnight, opacity]`, sorted by minute; the ends are held outside the range. */
export type TintKeys = readonly (readonly [number, number])[];

export interface TintSpec {
  /** CSS modifier: `.sr-tint--<name>`. */
  name: string;
  keys: TintKeys;
}

const H = 60;
const golden: TintSpec = {
  name: 'golden',
  keys: [
    [16 * H, 0],
    [17 * H + 15, 0.55],
    [18 * H, 0.75],
  ],
};

export const TINTS: Readonly<Partial<Record<BackgroundId, readonly TintSpec[]>>> = {
  'bedroom-dark': [
    {
      name: 'dawn',
      keys: [
        [6 * H + 30, 0],
        [8 * H, 0.85],
      ],
    },
  ],
  'bedroom-night-lamp': [
    {
      name: 'late',
      keys: [
        [0, 0.3],
        [20, 0.35],
        [21 * H, 0],
        [24 * H, 0.3],
      ],
    },
  ],
  'street-morning': [
    {
      name: 'haze',
      keys: [
        [8 * H + 30, 0.6],
        [10 * H + 30, 0],
      ],
    },
  ],
  office: [golden],
  cafe: [golden],
  kitchen: [golden],
  'night-food-street': [
    {
      name: 'dusk',
      keys: [
        [18 * H - 1, 0],
        [18 * H, 0.8],
        [19 * H + 15, 0],
      ],
    },
  ],
};

/** Minutes after local midnight, with seconds as a fraction. */
export const minuteOf = (time: Date): number =>
  time.getHours() * 60 + time.getMinutes() + time.getSeconds() / 60;

/** Opacity of a tint at `minute`: linear between keys, the first and last values held outside them. */
export function tintOpacity(keys: TintKeys, minute: number): number {
  const first = keys[0];
  if (!first) return 0;
  if (minute <= first[0]) return first[1];
  for (let i = 1; i < keys.length; i++) {
    const [m1, v1] = keys[i] as readonly [number, number];
    if (minute <= m1) {
      const [m0, v0] = keys[i - 1] as readonly [number, number];
      return m1 === m0 ? v1 : v0 + ((v1 - v0) * (minute - m0)) / (m1 - m0);
    }
  }
  return (keys[keys.length - 1] as readonly [number, number])[1];
}

/**
 * Live wall clock (session 03, PROJECT AC1.5): hands, hour dots and a centre cap drawn over the blank
 * clock face painted in each background, following the injected clock.
 */
import { dayKeyOf } from '../core';
import type { ClockSpot } from './backgrounds';

const SVG_NS = 'http://www.w3.org/2000/svg';

export interface HandAngles {
  hour: number;
  minute: number;
  second: number;
}

/**
 * Hand angles in degrees, clockwise from 12 o'clock. The hour and minute hands move continuously; the
 * second hand ticks once per second.
 */
export function clockAngles(time: Date): HandAngles {
  const seconds = time.getSeconds();
  const minutes = time.getMinutes() + seconds / 60;
  const hours = (time.getHours() % 12) + minutes / 60;
  return { hour: hours * 30, minute: minutes * 6, second: seconds * 6 };
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** The local time as `HH:MM` (text of the hidden clock time). */
export const clockText = (time: Date): string =>
  `${pad2(time.getHours())}:${pad2(time.getMinutes())}`;

/** The local date and time as `YYYY-MM-DDTHH:MM` (local day key; `datetime` of the hidden clock time). */
export const clockDateTime = (time: Date): string => `${dayKeyOf(time)}T${clockText(time)}`;

export interface WallClock {
  /** Decorative (`aria-hidden`); the scene's hidden `<time>` carries the time for assistive technology. */
  readonly element: SVGSVGElement;
  /** Turns the hands to `time` (skips work when nothing visible changed). */
  set(time: Date): void;
}

function node<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
  children: SVGElement[] = [],
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  el.append(...children);
  return el;
}

const hand = (cls: string, from: number, to: number, width: number): SVGLineElement =>
  node('line', { class: cls, x1: 0, y1: from, x2: 0, y2: -to, 'stroke-width': width });

/**
 * Clock overlay for the painted face at `spot` (board fractions; the face radius maps to 100 SVG units).
 * `seconds: false` hides the second hand (reduced motion).
 */
export function createWallClock(spot: ClockSpot, opts: { seconds: boolean }): WallClock {
  const dots = Array.from({ length: 12 }, (_, i) => {
    const angle = (i * Math.PI) / 6;
    return node('circle', {
      class: 'sr-clock__dot',
      cx: (86 * Math.sin(angle)).toFixed(2),
      cy: (-86 * Math.cos(angle)).toFixed(2),
      r: i % 3 === 0 ? 5 : 2.8,
    });
  });
  const hourShadow = node('g', {}, [hand('sr-clock__shadow', 10, 50, 10)]);
  const minuteShadow = node('g', {}, [hand('sr-clock__shadow', 12, 74, 7)]);
  const hourHand = node('g', {}, [hand('sr-clock__hand', 10, 50, 10)]);
  const minuteHand = node('g', {}, [hand('sr-clock__hand', 12, 74, 7)]);
  const secondHand = node('g', {}, [hand('sr-clock__second', 18, 80, 2.6)]);
  const svg = node(
    'svg',
    { class: 'sr-clock', viewBox: '-100 -100 200 200', 'aria-hidden': 'true', focusable: 'false' },
    [
      node('g', { class: 'sr-clock__dots' }, dots),
      node('g', { transform: 'translate(2.5 3.5)' }, [hourShadow, minuteShadow]),
      hourHand,
      minuteHand,
      ...(opts.seconds ? [secondHand] : []),
      node('circle', { class: 'sr-clock__cap', r: 8 }),
      node('circle', { class: 'sr-clock__pin', r: 3.4 }),
    ],
  );
  svg.style.left = `${spot.x * 100}%`;
  svg.style.top = `${spot.y * 100}%`;
  svg.style.width = `${spot.r * 200}%`;
  svg.style.setProperty('--sr-clock-ink', spot.ink);

  let shown = '';
  return {
    element: svg,
    set(time) {
      const { hour, minute, second } = clockAngles(time);
      const key = `${hour.toFixed(2)}|${minute.toFixed(2)}|${opts.seconds ? second : ''}`;
      if (key === shown) return;
      shown = key;
      const turn = (g: SVGGElement, angle: number): void => {
        g.setAttribute('transform', `rotate(${angle.toFixed(2)})`);
      };
      turn(hourHand, hour);
      turn(hourShadow, hour);
      turn(minuteHand, minute);
      turn(minuteShadow, minute);
      if (opts.seconds) turn(secondHand, second);
    },
  };
}

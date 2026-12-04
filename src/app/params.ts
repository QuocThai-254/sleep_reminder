/** Debug URL parameters (ARCHITECTURE §5.1). Web preview only; ignored unless `debug=1`. */
export interface DebugParams {
  /** `at=YYYY-MM-DDTHH:MM`: travel to this local time at start. */
  at: Date | null;
  /** `speed=N`: clock speed in virtual milliseconds per real millisecond. */
  speed: number | null;
  /** `seed=<hex>`: install seed for this page load only (deterministic tests). */
  seed: string | null;
}

const MAX_SPEED = 86_400;

/** Parses `location.search`; `null` unless `debug=1`. Invalid values are ignored. */
export function parseDebugParams(search: string): DebugParams | null {
  const params = new URLSearchParams(search);
  if (params.get('debug') !== '1') return null;
  return {
    at: parseLocalDateTime(params.get('at')),
    speed: parseSpeed(params.get('speed')),
    seed: parseSeed(params.get('seed')),
  };
}

/** `YYYY-MM-DDTHH:MM` as a local time; `null` when malformed or not a real local time. */
export function parseLocalDateTime(value: string | null): Date | null {
  const match = value === null ? null : /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day, hours, minutes] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const date = new Date(year, month - 1, day, hours, minutes);
  const exact =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    date.getHours() === hours &&
    date.getMinutes() === minutes;
  return exact ? date : null;
}

/** A positive clock speed up to one day per second; `null` otherwise. */
export function parseSpeed(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const speed = Number(value);
  return Number.isFinite(speed) && speed > 0 && speed <= MAX_SPEED ? speed : null;
}

/** Lowercase hex of 1–64 digits; `null` otherwise. */
export function parseSeed(value: string | null): string | null {
  return value !== null && /^[0-9a-f]{1,64}$/i.test(value) ? value.toLowerCase() : null;
}

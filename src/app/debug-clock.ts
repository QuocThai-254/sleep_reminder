import type { SettingValues, StoragePort } from '../contracts';

type DebugClock = NonNullable<SettingValues['debugClock']>;

/**
 * A saved debug time travel this version can apply, or null. An offset that is not a finite number
 * would move the clock to an invalid date and stop the start (QA-012); a speed that is not a positive
 * finite number reads as normal speed.
 */
export function validDebugClock(value: unknown): DebugClock | null {
  if (typeof value !== 'object' || value === null) return null;
  const { offsetMs, speed } = value as Record<string, unknown>;
  if (typeof offsetMs !== 'number' || !Number.isFinite(offsetMs)) return null;
  return {
    offsetMs,
    speed: typeof speed === 'number' && Number.isFinite(speed) && speed > 0 ? speed : 1,
  };
}

/**
 * Reads the saved debug time travel. One this version cannot apply is read as none and cleared; a
 * failed clear goes to `onError` and does not stop the caller.
 */
export async function readDebugClock(
  storage: Pick<StoragePort, 'getSetting' | 'setSetting'>,
  onError: (error: unknown) => void,
): Promise<DebugClock | null> {
  const saved: unknown = (await storage.getSetting('debugClock')) ?? null;
  const valid = validDebugClock(saved);
  if (saved !== null && valid === null) {
    await storage.setSetting('debugClock', null).catch(onError);
  }
  return valid;
}

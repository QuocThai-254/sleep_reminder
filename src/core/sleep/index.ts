/**
 * Sleep diary logic, pure (session 05; ARCHITECTURE §7.4). `nightWindow` and `detectSleepOnset` are the
 * contract entry points; the helpers find the nights the runtime has to check.
 */
export { detectSleepOnset, latestNight, nightOf, nightWindow, previousNight } from './detect';

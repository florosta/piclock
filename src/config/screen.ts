/** Backlight levels, of 31. The driver's lowest lit step is 1; 0 is no light at all. */
export const MAX_LEVEL = 31
export const MIN_LEVEL = 1
/** An untouched screen: still a clock, by night with its contrast taken down too (--night). */
export const DAY_IDLE_LEVEL = 2
export const NIGHT_IDLE_LEVEL = 1

export const DAY_IDLE_MS = 2 * 60 * 1000
export const NIGHT_IDLE_MS = 30 * 1000

/** After the touch that wakes the screen lifts, how long taps are still ignored:
 *  long enough for that touch's own click to land on nothing. */
export const WAKE_SHIELD_MS = 350

/** After something new comes up under a finger, how long a press on it is still ignored: long
 *  enough for the second tap of a double one. */
export const NEW_CONTENT_MS = 400

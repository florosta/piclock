/** Backlight levels, of 31. The driver's lowest lit step is 1; 0 is no light at all. */
export const MAX_LEVEL = 31
export const MIN_LEVEL = 1
/** Until something else is chosen in Settings, which remembers day and night apart. */
export const DAY_LEVEL = 15
export const NIGHT_LEVEL = 1
/** An untouched screen: still a clock, by night with its contrast taken down too (--night). */
export const DAY_IDLE_LEVEL = 2
export const NIGHT_IDLE_LEVEL = 1

export const DAY_IDLE_MS = 2 * 60 * 1000
export const NIGHT_IDLE_MS = 30 * 1000

/** Night, as hours of the day: from the first, up to the second. */
export const NIGHT_FROM = 21
export const NIGHT_TO = 7

/** After the touch that wakes the screen lifts, how long taps are still ignored:
 *  long enough for that touch's own click to land on nothing. */
export const WAKE_SHIELD_MS = 350

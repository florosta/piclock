/** How late a missed alarm or snooze may still ring, once the clock is back up. */
export const ALARM_GRACE_MS = 60 * 60 * 1000
/** How long an alarm rings with nobody answering before it stops itself. */
export const ALARM_RING_MS = 5 * 60 * 1000
/** How often the server looks for an alarm that is due. */
export const ALARM_TICK_MS = 10_000
export const SNOOZE_MINUTES = 9

/** The alarm's timings and levels. */

/** How long the sound takes to rise from quiet to full; slower if it is still dark. */
export const RISE_S = 12
export const RISE_DARK_S = 18
/** How far below full the rise begins. */
export const RISE_FROM_DB = -18

/** No answer after this long and the harsh backstop takes over. */
export const BACKSTOP_AFTER_MS = 3 * 60_000

/**
 * Slider percent the composed alarm plays at. 100 is where the Pi's output
 * saturates, so the music stays under it; only the backstop goes all the way.
 * ALARM_VOLUME in .env overrides it.
 */
export const ALARM_VOLUME = 85
export const BACKSTOP_VOLUME = 100

/** The day's piece is composed once an alarm is this close. */
export const COMPOSE_LEAD_MS = 10 * 60_000
/** A render slower than this is abandoned, and the bundled piece plays instead. */
export const COMPOSE_TIMEOUT_MS = 4 * 60_000
export const COMPOSE_ATTEMPTS = 2

/** What the piece is shaped by. HA being down only means the date decides alone. */
export const WEATHER_ENTITY = 'weather.forecast_home'
export const TEMPERATURE_ENTITY = 'sensor.home_outdoor_temperature'
export const SUN_ENTITY = 'sun.sun'
export const WEATHER_TIMEOUT_MS = 5000

/** What the alarm's voice says about the day. */

/** She talks about the weather from the alarm until this hour. */
export const DAY_ENDS = 22
/** A steady wind at or above this gets a mention. */
export const WINDY_KMH = 40
/** A high within this many degrees of now is "about there". */
export const SAME_TEMPERATURE = 2
/** Ice is a guess: damp air (or anything falling) at or below this many °C. */
export const ICY_BELOW = 0
export const ICY_HUMIDITY = 85

/** Alba, unhurried. The pace and the gaps between sentences were chosen by ear. */
export const VOICE_MODEL = 'en_GB-alba-medium.onnx'
export const VOICE_PACE = 1.15
export const VOICE_PAUSE_S = 0.4
/** Piper takes under 2 s on the Pi; past this it is stuck. */
export const VOICE_TIMEOUT_MS = 30_000

/** She starts this long into the music, which stays quiet until she is done. */
export const VOICE_FROM_S = 2.5
export const VOICE_LEVEL_DB = -20
export const VOICE_PEAK = 0.7
/** What she says includes the time, so it only plays if the alarm rings this close to it. */
export const VOICE_FRESH_MS = 60_000
export const VOICE_ATTEMPTS = 2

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

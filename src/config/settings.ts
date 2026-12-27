import { CLOCK_FACES } from './clockFaces.ts'
import { MAX_LEVEL, MIN_LEVEL } from './screen.ts'

/** Everything chosen in Settings but the main volume, which belongs to the Pi's sound system. */
export interface Settings {
  sleepTimerMinutes: number
  snoozeMinutes: number
  /** On the volume slider's scale. */
  alarmVolume: number
  alarmVoice: boolean
  /** Night, as hours of the day: from the first, up to the second. The same twice is no night. */
  nightFrom: number
  nightTo: number
  accentColor: string
  /** An id in CLOCK_FACES. */
  clockFace: string
  /** Whether the clock's colon swells and fades. */
  colonPulse: boolean
  speechLevelling: boolean
  /** Backlight levels. */
  dayBrightness: number
  nightBrightness: number
}

/** As the server has them. Each change is one version on; a restart counts from 0 again. */
export interface SavedSettings { version: number; settings: Settings }

export const DEFAULT_SETTINGS: Settings = {
  sleepTimerMinutes: 15,
  snoozeMinutes: 9,
  // 100 is where the Pi's output saturates, so the music stays under it.
  alarmVolume: 85,
  alarmVoice: true,
  nightFrom: 21,
  nightTo: 7,
  accentColor: '#e8c97a',
  clockFace: CLOCK_FACES[0].id,
  colonPulse: true,
  speechLevelling: true,
  dayBrightness: 15,
  nightBrightness: 1,
}

export interface Limit { min: number; max: number; step: number }

const HOUR: Limit = { min: 0, max: 23, step: 1 }
const LEVEL: Limit = { min: MIN_LEVEL, max: MAX_LEVEL, step: 1 }

export const LIMITS = {
  sleepTimerMinutes: { min: 5, max: 60, step: 5 },
  snoozeMinutes: { min: 1, max: 30, step: 1 },
  // Never silent: turning an alarm off is what the Alarm sheet is for. The slider's scale is
  // steep: 60 is about 18 dB under the default, and 20 would be 75 dB under, too quiet to hear.
  alarmVolume: { min: 60, max: 100, step: 1 },
  nightFrom: HOUR,
  nightTo: HOUR,
  dayBrightness: LEVEL,
  nightBrightness: LEVEL,
} satisfies Partial<Record<keyof Settings, Limit>>

/** After the first change, more are saved this long after the last, so a drag is two writes
    to the SD card, not one for every step. */
export const SAVE_DELAY_MS = 500
/** A save slower than this has failed. */
export const SETTINGS_TIMEOUT_MS = 5000

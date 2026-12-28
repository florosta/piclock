import { STAGE } from './clock.ts'
import { MAX_LEVEL, MIN_LEVEL } from './screen.ts'

/** Everything chosen in Settings but the main volume, which belongs to the Pi's sound system. */
export interface Settings {
  sleepTimerMinutes: number
  snoozeMinutes: number
  /** On the volume slider's scale. */
  alarmVolume: number
  alarmVoice: boolean
  /** Night, as "HH:MM": from the first, up to the second. The same twice is no night. */
  nightFrom: string
  nightTo: string
  speechLevelling: boolean
  /** The side bar in the minute's colours, not black and white. */
  sideBarColour: boolean
  /** The panels, too, apart from the side bar. */
  panelColour: boolean
  /** How thick the cuts in the clock's numbers are, and the space between them, in the stage's units. */
  digitGap: number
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
  nightFrom: '21:00',
  nightTo: '07:00',
  speechLevelling: true,
  sideBarColour: false,
  panelColour: false,
  digitGap: STAGE.gap,
  dayBrightness: 15,
  nightBrightness: 1,
}

export interface Limit { min: number; max: number; step: number }

const LEVEL: Limit = { min: MIN_LEVEL, max: MAX_LEVEL, step: 1 }

export const LIMITS = {
  sleepTimerMinutes: { min: 5, max: 60, step: 5 },
  snoozeMinutes: { min: 1, max: 30, step: 1 },
  // Never silent: turning an alarm off is what the Alarm sheet is for. The slider's scale is
  // steep: 60 is about 18 dB under the default, and 20 would be 75 dB under, too quiet to hear.
  alarmVolume: { min: 60, max: 100, step: 1 },
  // On the face's rows, so that the rising colour never stops part of the way through a cut.
  digitGap: { min: 0, max: 3 * STAGE.row, step: STAGE.row },
  dayBrightness: LEVEL,
  nightBrightness: LEVEL,
} satisfies Partial<Record<keyof Settings, Limit>>

/** After the first change, more are saved this long after the last, so a drag is two writes
    to the SD card, not one for every step. */
export const SAVE_DELAY_MS = 500
/** A save slower than this has failed: of a setting, or of an alarm. */
export const SETTINGS_TIMEOUT_MS = 5000

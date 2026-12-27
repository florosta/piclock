import { CLOCK_FACES } from '../config/clockFaces.ts'
import { LIMITS } from '../config/settings.ts'
import type { Limit, Settings } from '../config/settings.ts'

type Check = (value: unknown) => boolean

const within = ({ min, max, step }: Limit): Check => value =>
  typeof value === 'number' && value >= min && value <= max && (value - min) % step === 0
const onOrOff: Check = value => typeof value === 'boolean'

const CHECKS: Record<keyof Settings, Check> = {
  sleepTimerMinutes: within(LIMITS.sleepTimerMinutes),
  snoozeMinutes: within(LIMITS.snoozeMinutes),
  alarmVolume: within(LIMITS.alarmVolume),
  alarmVoice: onOrOff,
  nightFrom: within(LIMITS.nightFrom),
  nightTo: within(LIMITS.nightTo),
  accentColor: value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value),
  clockFace: value => CLOCK_FACES.some(face => face.id === value),
  colonPulse: onOrOff,
  speechLevelling: onOrOff,
  dayBrightness: within(LIMITS.dayBrightness),
  nightBrightness: within(LIMITS.nightBrightness),
}

const isObject = (data: unknown): data is Record<string, unknown> =>
  typeof data === 'object' && data !== null && !Array.isArray(data)

const known = (data: Record<string, unknown>) =>
  Object.entries(data).filter(([key]) => Object.hasOwn(CHECKS, key))
const allowed = ([key, value]: [string, unknown]) => CHECKS[key as keyof Settings](value)

/** A change from a page: the settings in it, or null if any is not allowed. */
export function parseSettings(body: unknown): Partial<Settings> | null {
  if (!isObject(body)) return null
  const entries = known(body)
  return entries.every(allowed) ? Object.fromEntries(entries) : null
}

/** Settings saved earlier, perhaps by another version: whatever is no longer allowed is left out. */
export function readSaved(data: unknown): Partial<Settings> {
  return isObject(data) ? Object.fromEntries(known(data).filter(allowed)) : {}
}

/** One step up or down, stopping at the ends. */
export const stepped = (value: number, by: 1 | -1, { min, max, step }: Limit): number =>
  Math.max(min, Math.min(max, value + by * step))

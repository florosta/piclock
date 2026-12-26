import { DAY_IDLE_LEVEL, NIGHT_FROM, NIGHT_IDLE_LEVEL, NIGHT_TO } from '../config/screen.ts'

export function isNight(now: Date): boolean {
  const h = now.getHours()
  return h >= NIGHT_FROM || h < NIGHT_TO
}

/** The backlight level: a ringing alarm gets the daytime level, whatever the hour. */
export function screenLevel({ ringing, asleep, night, day, dark }: {
  ringing: boolean
  asleep: boolean
  night: boolean
  day: number   // the level chosen for daytime
  dark: number  // the level chosen for night
}): number {
  if (ringing) return day
  if (asleep) return night ? NIGHT_IDLE_LEVEL : DAY_IDLE_LEVEL
  return night ? dark : day
}

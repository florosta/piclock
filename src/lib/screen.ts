import { DAY_IDLE_LEVEL, NIGHT_IDLE_LEVEL } from '../config/screen.ts'

/** Whether it is night: from the first hour, up to the second. The same hour twice is no night. */
export function isNight(now: Date, from: number, to: number): boolean {
  const h = now.getHours()
  return from <= to ? h >= from && h < to : h >= from || h < to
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

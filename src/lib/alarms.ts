import { ALARM_GRACE_MS } from '../config/alarms.ts'
import type { Alarm, Snooze } from '../types.ts'

export const LONG_DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const DAY_NAMES = LONG_DAY_NAMES.map(name => name.slice(0, 3))
/** The days of the week from Monday, as Date numbers them. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0]
const DAY_MS = 24 * 60 * 60 * 1000

/** A time of day as "HH:MM", in 24 hours. */
export const isTime = (value: unknown): value is string =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

export const twoDigits = (n: number) => String(n).padStart(2, '0')
/** An hour and a minute as "HH:MM". */
export const timeText = (hour: number, minute: number) => `${twoDigits(hour)}:${twoDigits(minute)}`

export const timeOf = (at: Date) => timeText(at.getHours(), at.getMinutes())

type Schedule = Pick<Alarm, 'time' | 'days'>

// Built from local calendar parts, so an alarm keeps its wall-clock time across
// a clock change, and one set inside the skipped hour still rings.
function occurrence(alarm: Schedule, now: Date, dayOffset: number): Date {
  const [h, m] = alarm.time.split(':').map(Number)
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, h, m)
}

const runsOn = (alarm: Schedule, day: Date) => alarm.days.length === 0 || alarm.days.includes(day.getDay())

/** The first time after `now` the alarm is set for. */
export function nextOccurrence(alarm: Schedule, now: Date): Date | null {
  for (let offset = 0; offset <= 7; offset++) {
    const at = occurrence(alarm, now, offset)
    if (at > now && runsOn(alarm, at)) return at
  }
  return null
}

/** The latest time at or before `now` the alarm was set for. */
export function lastOccurrence(alarm: Schedule, now: Date): Date | null {
  for (let offset = 0; offset >= -7; offset--) {
    const at = occurrence(alarm, now, offset)
    if (at <= now && runsOn(alarm, at)) return at
  }
  return null
}

/**
 * Should it ring now? True from its time until ALARM_GRACE_MS after, so an alarm
 * missed while the server was down rings late rather than never. `since` is when
 * it was last set or last rang: a time before that is not owed.
 */
export function isDue(alarm: Alarm, now: Date, since: number): boolean {
  if (!alarm.enabled) return false
  const at = lastOccurrence(alarm, now)?.getTime()
  return at !== undefined && at > since && now.getTime() - at <= ALARM_GRACE_MS
}

interface NextAlarm {
  alarm: Alarm
  at: Date
}

/** What rings next, and when: one of the alarms, or the snooze if that ends no later. */
export function findNextAlarm(alarms: Alarm[], now: Date, snooze: Snooze | null = null): NextAlarm | null {
  let next: NextAlarm | null = snooze && { alarm: snooze.alarm, at: new Date(snooze.until) }
  for (const alarm of alarms) {
    if (!alarm.enabled) continue
    const at = nextOccurrence(alarm, now)
    if (at && (!next || at < next.at)) next = { alarm, at }
  }
  return next
}

export interface AlarmTime {
  time: string
  /** As Date numbers it; null inside the next 24 hours. Beyond, the bare time would mislead. */
  day: number | null
}

export function nextAlarmTime({ at }: NextAlarm, now: Date): AlarmTime {
  return {
    time: timeOf(at),
    day: at.getTime() - now.getTime() < DAY_MS ? null : at.getDay(),
  }
}

/** The alarms as they are listed: the snoozed one is on, though a one-off has turned itself off. */
export const snoozedOn = (alarms: Alarm[], snooze: Snooze | null): Alarm[] =>
  alarms.map(a => (a.id === snooze?.alarm.id ? { ...a, enabled: true } : a))

const USUAL_DAYS: Record<string, string> = {
  '': 'Once', '12345': 'Weekdays', '60': 'Weekends', '1234560': 'Every day',
}

/** The days an alarm runs on, in words. */
export function daysText(days: number[]): string {
  const chosen = WEEK.filter(day => days.includes(day))
  return USUAL_DAYS[chosen.join('')] ?? chosen.map(day => DAY_NAMES[day]).join(' ')
}

/** The next five that way, round the hour. */
export function minuteStepped(minute: number, by: 1 | -1): number {
  const five = by > 0 ? Math.floor(minute / 5) + 1 : Math.ceil(minute / 5) - 1
  return (five * 5 + 60) % 60
}

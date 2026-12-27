import { randomUUID } from 'crypto'
import { existsSync, readFileSync } from 'fs'
import path from 'path'
import { ALARM_GRACE_MS, ALARM_RING_MS } from '../src/config/alarms.ts'
import { isDue, isTime } from '../src/lib/alarms.ts'
import type { Alarm, Snooze } from '../src/types.ts'
import { writeJson } from './jsonFile.ts'

/** An alarm as alarms.json holds it. */
export interface StoredAlarm extends Alarm {
  armedAt?: number    // ms: when it was last set, so a time already past is not owed
  lastFired?: number  // ms
}

/** What has to outlive a restart: alarm-state.json. */
interface State {
  /** volume: the sound level to go back to once it stops. */
  ringing: { alarm: Alarm; since: number; volume: string | null } | null
  snooze: Snooze | null
}

export interface AlarmDeps {
  dir: string
  /** Starts the sound. Given the level to go back to if one is already held; returns the one to hold. */
  startSound: (volume: string | null) => string | null
  stopSound: (volume: string | null) => void
  onRing: (alarm: Alarm) => void
  onQuiet: () => void
  /** The snooze there is now, at each change: null once it rings, or is ended. */
  onSnooze: (snooze: Snooze | null) => void
  now?: () => Date
}

export type AlarmInput = Pick<Alarm, 'time' | 'days' | 'enabled'>

/** The fields a client may set, checked; null if any is wrong. */
export function parseAlarmInput(body: unknown): Partial<AlarmInput> | null {
  if (typeof body !== 'object' || body === null) return null
  const { time, days, enabled } = body as Record<string, unknown>
  const input: Partial<AlarmInput> = {}
  if (time !== undefined) {
    if (!isTime(time)) return null
    input.time = time
  }
  if (days !== undefined) {
    if (!Array.isArray(days) || !days.every(d => Number.isInteger(d) && d >= 0 && d <= 6)) return null
    input.days = days
  }
  if (enabled !== undefined) {
    if (typeof enabled !== 'boolean') return null
    input.enabled = enabled
  }
  return input
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * The alarms, and whether one is ringing or snoozed. Ringing never waits on the
 * disk: a write that fails (a full card) is logged and memory carries on.
 */
export function createAlarmClock(deps: AlarmDeps) {
  const alarmsFile = path.join(deps.dir, 'alarms.json')
  const stateFile = path.join(deps.dir, 'alarm-state.json')
  const now = deps.now ?? (() => new Date())

  // The last list read or written, for when the file cannot be read.
  let lastGood: StoredAlarm[] = []
  // Mirrors lastFired, so an alarm whose write failed does not ring again next tick.
  const fired = new Map<string, number>()
  let state: State = { ringing: null, snooze: null }

  function load(): StoredAlarm[] {
    if (!existsSync(alarmsFile)) return lastGood
    try {
      const alarms: unknown = JSON.parse(readFileSync(alarmsFile, 'utf8'))
      if (!Array.isArray(alarms)) throw new Error('not a list')
      lastGood = alarms
    } catch (e) {
      console.error('alarms.json could not be read:', message(e))
    }
    return lastGood
  }

  function save(alarms: StoredAlarm[]) {
    writeJson(alarmsFile, alarms)
    lastGood = alarms
  }

  function setState(next: Partial<State>) {
    const { snooze } = state
    state = { ...state, ...next }
    try { writeJson(stateFile, state) } catch (e) { console.error('alarm state not saved:', message(e)) }
    if (state.snooze !== snooze) deps.onSnooze(state.snooze)
  }

  function ring(alarm: Alarm) {
    console.log(`Ringing alarm: ${alarm.time}`)
    const volume = deps.startSound(state.ringing?.volume ?? null)
    setState({ ringing: { alarm, since: now().getTime(), volume } })
    deps.onRing(alarm)
  }

  function quiet() {
    deps.stopSound(state.ringing?.volume ?? null)
  }

  /** Whatever is ringing is another alarm, or this one again: it rings on. */
  function endSnooze(id: string) {
    if (state.snooze?.alarm.id === id) setState({ snooze: null })
  }

  return {
    /** Once, at startup: pick up an alarm that was ringing when the server went down. */
    start() {
      const t = now().getTime()
      try {
        if (existsSync(stateFile)) state = { ...state, ...JSON.parse(readFileSync(stateFile, 'utf8')) }
      } catch (e) {
        console.error('alarm-state.json could not be read:', message(e))
      }
      const alarms = load()
      // Alarms from before armedAt existed: whether they already rang today is unknown.
      if (alarms.some(a => a.armedAt === undefined)) {
        try { save(alarms.map(a => ({ ...a, armedAt: a.armedAt ?? t }))) }
        catch (e) { console.error('alarms.json not saved:', message(e)) }
      }
      if (!state.ringing) return
      if (t - state.ringing.since <= ALARM_GRACE_MS) ring(state.ringing.alarm)
      else { quiet(); setState({ ringing: null }) }
    },

    tick() {
      const at = now()
      const t = at.getTime()

      // Nobody answered. Any snooze belongs to another alarm, and still stands.
      if (state.ringing && t - state.ringing.since >= ALARM_RING_MS) {
        console.log(`Alarm unanswered, giving up: ${state.ringing.alarm.time}`)
        quiet()
        setState({ ringing: null })
        deps.onQuiet()
      }

      const { snooze } = state
      if (snooze && t >= snooze.until) {
        if (t - snooze.until <= ALARM_GRACE_MS) ring(snooze.alarm)
        setState({ snooze: null })
      }

      const alarms = load()
      const due = alarms.filter(a =>
        isDue(a, at, Math.max(a.armedAt ?? 0, a.lastFired ?? 0, fired.get(a.id) ?? 0)))
      if (due.length === 0) return
      due.forEach(a => fired.set(a.id, t))
      // Several at once, after an outage, are one alarm to whoever is in bed.
      const { id, time, days, enabled } = due[due.length - 1]
      ring({ id, time, days, enabled })
      try {
        save(alarms.map(a => due.includes(a)
          ? { ...a, lastFired: t, enabled: a.days.length > 0 }  // a one-off is done
          : a))
      } catch (e) {
        console.error('alarms.json not saved:', message(e))
      }
    },

    dismiss() {
      quiet()
      setState({ ringing: null, snooze: null })
      deps.onQuiet()
    },

    snooze(minutes: number) {
      // Pressed twice, it is not ringing the second time.
      const alarm = state.ringing?.alarm ?? state.snooze?.alarm ?? { id: 'snooze', time: '', days: [], enabled: true }
      quiet()
      setState({ ringing: null, snooze: { alarm, until: now().getTime() + minutes * 60_000 } })
      deps.onQuiet()
    },

    ringing: (): Alarm | null => state.ringing?.alarm ?? null,

    snoozed: (): Snooze | null => state.snooze,

    list: load,

    // These throw if the write fails: the caller must hear that an alarm was not set. Turning an
    // alarm off or deleting it ends its snooze, once that is saved. Editing it does not: better one
    // ring too many than none.
    add(input: AlarmInput): StoredAlarm {
      // Sent again because the first answer was lost: a second one would ring on after the first is off.
      const twin = load().find(a =>
        a.enabled === input.enabled && a.time === input.time && String(a.days) === String(input.days))
      if (twin) return twin
      const alarm = { ...input, id: randomUUID(), armedAt: now().getTime() }
      save([...load(), alarm])
      return alarm
    },

    update(id: string, input: Partial<AlarmInput>): StoredAlarm | null {
      const alarms = load()
      const current = alarms.find(a => a.id === id)
      if (!current) return null
      const alarm = { ...current, ...input, armedAt: now().getTime() }
      save(alarms.map(a => (a.id === id ? alarm : a)))
      if (input.enabled === false) endSnooze(id)
      return alarm
    },

    remove(id: string) {
      save(load().filter(a => a.id !== id))
      endSnooze(id)
    },
  }
}

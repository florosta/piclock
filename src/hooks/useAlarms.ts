import { useEffect, useMemo, useState } from 'react'
import { SETTINGS_TIMEOUT_MS } from '../config/settings'
import { findNextAlarm, nextAlarmLabel, snoozedOn } from '../lib/alarms'
import { okJson } from '../lib/okJson'
import { sendJson } from '../lib/sendJson'
import { listenToServer } from '../lib/serverEvents'
import type { Alarm, Snooze } from '../types'
import { useNowEvery } from './useNow'

/** How often the next alarm is worked out again as time passes. */
const NEXT_ALARM_MS = 30_000

const NO_ALARMS: Alarm[] = []

const fetchList = () => fetch('/api/alarms').then(okJson) as Promise<Alarm[]>

export function useAlarms() {
  const [saved, setSaved] = useState<Alarm[] | null>(null)  // null until the server has answered
  const [snoozed, setSnoozed] = useState<Snooze | null>(null)
  // The same list until one of them changes: a new one shuts a row that is swiped open.
  const alarms = useMemo(() => snoozedOn(saved ?? NO_ALARMS, snoozed), [saved, snoozed])
  const [firingAlarm, setFiringAlarm] = useState<Alarm | null>(null)

  const now = useNowEvery(NEXT_ALARM_MS)

  function fetchAlarms() {
    fetchList().then(setSaved).catch(() => {})
  }

  useEffect(() => {
    fetchAlarms()

    return listenToServer({
      // Re-fetch on reconnect so alarms stay current after server restarts
      open: fetchAlarms,
      alarm: ({ alarm }: { alarm: Alarm }) => {
        setFiringAlarm(alarm)
        fetchAlarms()  // a one-off has just turned itself off
      },
      // Also sent on connecting when nothing is ringing, so a stale overlay clears.
      'alarm-dismissed': () => setFiringAlarm(null),
      snooze: ({ snooze }: { snooze: Snooze | null }) => setSnoozed(snooze),
    })
  }, [])

  // The list only ever shows what the server saved: after any change, whether or
  // not it was accepted, it is read back rather than assumed. True once saved.
  async function change(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<boolean> {
    const done = await sendJson(method, `/api/alarms${path}`, body, { signal: AbortSignal.timeout(SETTINGS_TIMEOUT_MS) })
      .then(res => res.ok, () => false)
    if (!done) console.error('Alarm not saved')
    fetchAlarms()
    return done
  }

  const addAlarm = (data: Omit<Alarm, 'id'>) => change('', 'POST', data)
  const editAlarm = (id: string, data: Omit<Alarm, 'id'>) => change(`/${id}`, 'PATCH', data)
  const deleteAlarm = (id: string) => change(`/${id}`, 'DELETE')

  async function toggleAlarm(id: string) {
    const alarm = alarms.find(a => a.id === id)
    if (alarm) await change(`/${id}`, 'PATCH', { enabled: !alarm.enabled })
  }

  async function dismiss() {
    await fetch('/api/alarm/dismiss', { method: 'POST' })
    setFiringAlarm(null)
  }

  /** For as long as Settings says, which the server knows. */
  async function snooze() {
    await fetch('/api/alarm/snooze', { method: 'POST' })
    setFiringAlarm(null)
  }

  const next = findNextAlarm(alarms, now, snoozed)
  const nextAlarm = saved === null ? undefined : next && nextAlarmLabel(next, now)

  return { alarms, loading: saved === null, firingAlarm, nextAlarm, addAlarm, editAlarm, toggleAlarm, deleteAlarm, dismiss, snooze }
}

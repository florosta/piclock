import { useEffect, useState } from 'react'
import { findNextAlarm, nextAlarmLabel } from '../lib/alarms'
import { listenToServer } from '../lib/serverEvents'
import type { Alarm } from '../types'

/** How often the next alarm is worked out again as time passes. */
const NEXT_ALARM_MS = 30_000

const NO_ALARMS: Alarm[] = []

const fetchList = () => fetch('/api/alarms').then(r => r.json() as Promise<Alarm[]>)

export function useAlarms() {
  const [saved, setSaved] = useState<Alarm[] | null>(null)  // null until the server has answered
  const alarms = saved ?? NO_ALARMS
  const [firingAlarm, setFiringAlarm] = useState<Alarm | null>(null)

  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), NEXT_ALARM_MS)
    return () => clearInterval(id)
  }, [])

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
    })
  }, [])

  // The list only ever shows what the server saved: after any change, whether or
  // not it was accepted, it is read back rather than assumed.
  async function change(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown) {
    try {
      const res = await fetch(`/api/alarms${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      if (!res.ok) console.error(`Alarm not saved: ${res.status}`)
    } catch (e) {
      console.error('Alarm not saved', e)
    }
    fetchAlarms()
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

  const next = findNextAlarm(alarms, now)
  const nextAlarm = next && nextAlarmLabel(next, now)

  return { alarms, loading: saved === null, firingAlarm, nextAlarm, addAlarm, editAlarm, toggleAlarm, deleteAlarm, dismiss, snooze }
}

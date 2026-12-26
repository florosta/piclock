import { useEffect, useState } from 'react'
import { SNOOZE_MINUTES } from '../config/alarms'
import { findNextAlarm, nextAlarmLabel } from '../lib/alarms'
import type { Alarm } from '../types'

export type { Alarm }

/** How often the next alarm is worked out again as time passes. */
const NEXT_ALARM_MS = 30_000

const fetchList = () => fetch('/api/alarms').then(r => r.json() as Promise<Alarm[]>)

export function useAlarms() {
  const [alarms, setAlarms] = useState<Alarm[]>([])
  const [firingAlarm, setFiringAlarm] = useState<Alarm | null>(null)

  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), NEXT_ALARM_MS)
    return () => clearInterval(id)
  }, [])

  function fetchAlarms() {
    fetchList().then(setAlarms).catch(() => {})
  }

  useEffect(() => {
    fetchAlarms()

    const es = new EventSource('/api/events')
    // Re-fetch on reconnect so alarms stay current after server restarts
    es.addEventListener('open', () => fetchAlarms())
    es.addEventListener('alarm', (e: MessageEvent) => {
      const { alarm } = JSON.parse(e.data)
      setFiringAlarm(alarm)
      fetchAlarms()  // a one-off has just turned itself off
    })
    // Also sent on connecting when nothing is ringing, so a stale overlay clears.
    es.addEventListener('alarm-dismissed', () => setFiringAlarm(null))
    return () => es.close()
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

  async function snooze(minutes = SNOOZE_MINUTES) {
    await fetch('/api/alarm/snooze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minutes }),
    })
    setFiringAlarm(null)
  }

  const next = findNextAlarm(alarms, now)
  const nextAlarm = next && nextAlarmLabel(next, now)

  return { alarms, firingAlarm, nextAlarm, addAlarm, editAlarm, toggleAlarm, deleteAlarm, dismiss, snooze }
}

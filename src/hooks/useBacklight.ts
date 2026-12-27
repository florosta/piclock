import { useEffect, useState } from 'react'
import { DAY_IDLE_MS, NIGHT_IDLE_MS, WAKE_SHIELD_MS } from '../config/screen'
import type { Settings } from '../config/settings'
import { isNight, screenLevel } from '../lib/screen'
import { useIdle } from './useIdle'

// The app also opens in any browser on the LAN. Only the clock itself may dim,
// sleep or light the panel; a phone changes it through Settings alone.
export const ON_PANEL = ['localhost', '127.0.0.1'].includes(location.hostname)

function postLevel(value: number) {
  fetch('/api/brightness', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value }),
  }).catch(() => {})
}

export interface BacklightState {
  night: boolean
  /** Untouched for a while: dimmed, and by night the night face too. */
  asleep: boolean
  /** Asleep, or only just touched: taps wake the screen and press nothing. */
  shielded: boolean
}

export function useBacklight(ringing: boolean, settings: Settings): BacklightState {
  const [now, setNow] = useState(() => new Date())
  const night = isNight(now, settings.nightFrom, settings.nightTo)
  const [asleep, setAsleep] = useState(false)
  const [waking, setWaking] = useState(false)

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  useIdle(night ? NIGHT_IDLE_MS : DAY_IDLE_MS, () => { if (ON_PANEL) setAsleep(true) })

  useEffect(() => {
    if (!asleep) return
    const wake = () => { setAsleep(false); setWaking(true) }
    document.addEventListener('pointerdown', wake)
    return () => document.removeEventListener('pointerdown', wake)
  }, [asleep])

  // Lit the moment it is touched, but shielded until that touch is over.
  useEffect(() => {
    if (!waking) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const lifted = () => { clearTimeout(timer); timer = setTimeout(() => setWaking(false), WAKE_SHIELD_MS) }
    window.addEventListener('pointerup', lifted)
    window.addEventListener('pointercancel', lifted)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerup', lifted)
      window.removeEventListener('pointercancel', lifted)
    }
  }, [waking])

  const level = screenLevel({
    ringing, asleep, night, day: settings.dayBrightness, dark: settings.nightBrightness,
  })
  useEffect(() => { if (ON_PANEL) postLevel(level) }, [level])

  return {
    night: night && !ringing,
    asleep: asleep && !ringing,
    shielded: (asleep || waking) && !ringing,
  }
}

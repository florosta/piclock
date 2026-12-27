import { useEffect, useState } from 'react'
import {
  DAY_IDLE_MS, DAY_LEVEL, MAX_LEVEL, MIN_LEVEL, NIGHT_IDLE_MS, NIGHT_LEVEL, WAKE_SHIELD_MS,
} from '../config/screen'
import { isNight, screenLevel } from '../lib/screen'
import { useIdle } from './useIdle'

// Remembered here, never read back from the backlight: that may be dimmed.
const DAY_KEY = 'piclock-brightness'
const NIGHT_KEY = 'piclock-brightness-night'

// The app also opens in any browser on the LAN. Only the clock itself may dim,
// sleep or light the panel; a phone changes it through Settings alone.
export const ON_PANEL = ['localhost', '127.0.0.1'].includes(location.hostname)

const stored = (key: string, fallback: number) => Number(localStorage.getItem(key)) || fallback

function postLevel(value: number) {
  fetch('/api/brightness', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value }),
  }).catch(() => {})
}

export interface BacklightState {
  /** The level chosen for this time of day. */
  brightness: number
  setBrightness: (value: number) => void
  /** The level chosen for daytime, whatever the hour. */
  dayBrightness: number
  night: boolean
  /** Untouched for a while: dimmed, and by night the night face too. */
  asleep: boolean
  /** Asleep, or only just touched: taps wake the screen and press nothing. */
  shielded: boolean
}

export function useBacklight(ringing: boolean): BacklightState {
  const [day, setDay] = useState(() => stored(DAY_KEY, DAY_LEVEL))
  const [dark, setDark] = useState(() => stored(NIGHT_KEY, NIGHT_LEVEL))
  const [night, setNight] = useState(() => isNight(new Date()))
  const [asleep, setAsleep] = useState(false)
  const [waking, setWaking] = useState(false)

  useEffect(() => {
    const id = setInterval(() => setNight(isNight(new Date())), 30_000)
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

  const level = screenLevel({ ringing, asleep, night, day, dark })
  useEffect(() => { if (ON_PANEL) postLevel(level) }, [level])

  function setBrightness(value: number) {
    const v = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, value))
    localStorage.setItem(night ? NIGHT_KEY : DAY_KEY, String(v))
    if (night) setDark(v)
    else setDay(v)
    if (!ON_PANEL) postLevel(v)
  }

  return {
    brightness: night ? dark : day,
    setBrightness,
    dayBrightness: day,
    night: night && !ringing,
    asleep: asleep && !ringing,
    shielded: (asleep || waking) && !ringing,
  }
}

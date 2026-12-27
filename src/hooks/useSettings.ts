import { useEffect, useState } from 'react'
import { findClockFace } from '../config/clockFaces'
import type { ClockFace } from '../config/clockFaces'
import type { BacklightState } from './useBacklight'

const COLOUR_KEY = 'piclock-accent'
const DEFAULT_COLOUR = '#e8c97a'
const FACE_KEY = 'piclock-clock-face'
// Stored as 'off' when turned off; anything else, including nothing yet, is on.
const LEVELLING_KEY = 'piclock-speech-levelling'

function applyAccent(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 0xff
  const g = (n >> 8) & 0xff
  const b = n & 0xff
  const root = document.documentElement.style
  root.setProperty('--amber', hex)
  root.setProperty('--amber-dim', `rgba(${r},${g},${b},0.4)`)
  root.setProperty('--amber-faint', `rgba(${r},${g},${b},0.12)`)
}

export interface SettingsState {
  brightness: number
  setBrightness: (value: number) => void
  shutdown: () => void
  /** Leaves the clock for the Pi's desktop, which closes this page. False if it did not open. */
  openDesktop: () => Promise<boolean>
  accentColor: string
  setAccentColor: (hex: string) => void
  clockFace: ClockFace
  setClockFace: (face: ClockFace) => void
  speechLevelling: boolean
  setSpeechLevelling: (on: boolean) => void
}

export function useSettings(backlight: BacklightState): SettingsState {
  const [accentColor, setAccentColorState] = useState(
    () => localStorage.getItem(COLOUR_KEY) ?? DEFAULT_COLOUR
  )
  const [clockFace, setClockFaceState] = useState(
    () => findClockFace(localStorage.getItem(FACE_KEY))
  )
  const [speechLevelling, setSpeechLevellingState] = useState(
    () => localStorage.getItem(LEVELLING_KEY) !== 'off'
  )

  useEffect(() => { applyAccent(accentColor) }, [accentColor])

  function shutdown() {
    fetch('/api/system/shutdown', { method: 'POST' }).catch(() => {})
  }

  function openDesktop() {
    return fetch('/api/system/desktop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // The desktop has no night face, so it needs the daytime level to be readable.
      body: JSON.stringify({ brightness: backlight.dayBrightness }),
    }).then(r => r.ok, () => false)
  }

  function setAccentColor(hex: string) {
    localStorage.setItem(COLOUR_KEY, hex)
    setAccentColorState(hex)
  }

  function setClockFace(face: ClockFace) {
    localStorage.setItem(FACE_KEY, face.id)
    setClockFaceState(face)
  }

  function setSpeechLevelling(on: boolean) {
    localStorage.setItem(LEVELLING_KEY, on ? 'on' : 'off')
    setSpeechLevellingState(on)
  }

  return {
    brightness: backlight.brightness, setBrightness: backlight.setBrightness, shutdown, openDesktop,
    accentColor, setAccentColor, clockFace, setClockFace, speechLevelling, setSpeechLevelling,
  }
}

import { useEffect, useState } from 'react'
import type { BacklightState } from './useBacklight'

const COLOUR_KEY = 'piclock-accent'
const DEFAULT_COLOUR = '#e8c97a'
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
  accentColor: string
  setAccentColor: (hex: string) => void
  speechLevelling: boolean
  setSpeechLevelling: (on: boolean) => void
}

export function useSettings(backlight: BacklightState): SettingsState {
  const [accentColor, setAccentColorState] = useState(
    () => localStorage.getItem(COLOUR_KEY) ?? DEFAULT_COLOUR
  )
  const [speechLevelling, setSpeechLevellingState] = useState(
    () => localStorage.getItem(LEVELLING_KEY) !== 'off'
  )

  useEffect(() => { applyAccent(accentColor) }, [accentColor])

  function shutdown() {
    fetch('/api/system/shutdown', { method: 'POST' }).catch(() => {})
  }

  function setAccentColor(hex: string) {
    localStorage.setItem(COLOUR_KEY, hex)
    setAccentColorState(hex)
  }

  function setSpeechLevelling(on: boolean) {
    localStorage.setItem(LEVELLING_KEY, on ? 'on' : 'off')
    setSpeechLevellingState(on)
  }

  return {
    brightness: backlight.brightness, setBrightness: backlight.setBrightness, shutdown, accentColor, setAccentColor,
    speechLevelling, setSpeechLevelling,
  }
}

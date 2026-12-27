import { useEffect, useState } from 'react'
import { findClockFace } from '../config/clockFaces'
import type { ClockFace } from '../config/clockFaces'
import { DEFAULT_SETTINGS, SETTINGS_TIMEOUT_MS } from '../config/settings'
import type { Settings } from '../config/settings'
import { readSaved } from '../lib/settings'
import { createSettingsSync } from '../lib/settingsSync'

// The server keeps the settings. This copy only draws the right colour and face
// before it has answered.
const COPY_KEY = 'piclock-settings'

function readCopy(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...readSaved(JSON.parse(localStorage.getItem(COPY_KEY) ?? '{}')) }
  } catch {
    return DEFAULT_SETTINGS
  }
}

async function send(change: Partial<Settings>): Promise<Settings> {
  const res = await fetch('/api/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
    signal: AbortSignal.timeout(SETTINGS_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
}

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
  values: Settings
  /** Shows at once, on this page; saved, and on every other page, a moment later. */
  change: (change: Partial<Settings>) => void
  clockFace: ClockFace
  shutdown: () => Promise<void>
  /** Leaves the clock for the Pi's desktop, which closes this page. False if it did not open. */
  openDesktop: () => Promise<boolean>
}

export function useSettings(): SettingsState {
  const [values, setValues] = useState(readCopy)
  const [sync] = useState(() => createSettingsSync({ initial: values, send, onChange: setValues }))

  useEffect(() => {
    // Sent on connecting too, so a page is never left behind by a restart.
    const events = new EventSource('/api/events')
    events.addEventListener('settings', (e: MessageEvent) => sync.receive(JSON.parse(e.data)))
    return () => events.close()
  }, [sync])

  useEffect(() => { localStorage.setItem(COPY_KEY, JSON.stringify(values)) }, [values])
  useEffect(() => { applyAccent(values.accentColor) }, [values.accentColor])

  // Both of these close the page, so anything not yet saved goes first.
  async function shutdown() {
    await sync.flush()
    await fetch('/api/system/shutdown', { method: 'POST' }).catch(() => {})
  }

  async function openDesktop() {
    await sync.flush()
    return fetch('/api/system/desktop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // The desktop has no night face, so it needs the daytime level to be readable.
      body: JSON.stringify({ brightness: values.dayBrightness }),
    }).then(r => r.ok, () => false)
  }

  return { values, change: sync.change, clockFace: findClockFace(values.clockFace), shutdown, openDesktop }
}

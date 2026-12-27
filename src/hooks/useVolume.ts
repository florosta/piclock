import { useEffect, useRef, useState } from 'react'
import { okJson } from '../lib/okJson'
import { sendJson } from '../lib/sendJson'

/**
 * System volume, with a fallback.
 *
 * The server drives the PipeWire sink (or an ALSA control, if that is all the Pi
 * has). If it finds neither it says so — `supported: false` — and rather than
 * presenting a control that silently does nothing we fall back to the podcast's
 * own gain, which at least covers the podcast. That gain is the speech chain's
 * output gain (useSpeechChain), applied to the <audio> element itself only until
 * the element is routed through the chain, or if it never is: once routed, the
 * element's volume is not relied on.
 *
 * That fallback is a substitute, never a second stage. When the server is
 * driving the sink the podcast's gain stays wide open: attenuating in both places
 * multiplies (80% sink x 80% element = 64%), so the podcast would sit quieter
 * than the alarm at every setting and disappear at low ones — and mpv plays the
 * alarm straight to the same sink, so it would never match.
 *
 * Writes are optimistic and throttled: dragging the slider must feel immediate,
 * but must not shell out on every repeat.
 */

const WRITE_MS = 120

export interface VolumeState {
  value: number
  /** False when the server found no volume control — the control is then local. */
  systemVolume: boolean
  set: (value: number) => void
  /** Reads it again: it can change without this page, as while an alarm rings. */
  refresh: () => void
}

export function useVolume(setPodcastGain: (gain: number) => void): VolumeState {
  const [value, setValue] = useState(50)
  const [systemVolume, setSystemVolume] = useState(true)
  const pending = useRef<number | null>(null)
  const sent = useRef<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function refresh() {
    sent.current = null
    fetch('/api/volume')
      .then(okJson)
      .then(({ value, supported }: { value: number; supported: boolean }) => {
        if (sent.current !== null) return  // moved meanwhile
        setSystemVolume(supported)
        if (supported) setValue(value)  // or it is the podcast's own, which the server does not know
      })
      .catch(() => {})
  }

  useEffect(() => {
    refresh()
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [])

  function flush() {
    timer.current = null
    const next = pending.current
    pending.current = null
    // Nothing new to say: the trailing write after a drag would otherwise
    // repeat the value the leading write already sent.
    if (next === null || next === sent.current) return
    sent.current = next
    sendJson('POST', '/api/volume', { value: next })
      .then(okJson)
      .then(({ ok }: { ok: boolean }) => { if (!ok) setSystemVolume(false) })
      .catch(() => {})
  }

  function set(next: number) {
    setValue(next)
    pending.current = next
    if (timer.current === null) {
      // Send the first move immediately, then at most one write per WRITE_MS.
      flush()
      timer.current = setTimeout(flush, WRITE_MS)
    }
  }

  // One place owns the podcast's gain, so it also corrects itself if the server
  // turns out not to support system volume after the first write.
  useEffect(() => {
    setPodcastGain(systemVolume ? 1 : value / 100)
  }, [setPodcastGain, systemVolume, value])

  return { value, systemVolume, set, refresh }
}

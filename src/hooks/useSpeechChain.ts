import { useCallback, useMemo, useRef } from 'react'
import { createSpeechChain, type SpeechChain } from '../lib/speechChain'

/**
 * The podcast's path out: <audio> -> speech chain -> output gain -> speakers.
 *
 * Built lazily by start(), which usePlayer calls on every play (a user gesture,
 * so the AudioContext is allowed to run). The element is wrapped only once the
 * context is known to be running: createMediaElementSource redirects the
 * element's sound into the graph for good, and a context that never starts
 * would leave the podcast silent. Until then, and if anything here fails, the
 * element plays straight to the speakers, unprocessed. Playback never depends
 * on the graph.
 *
 * Once wrapped, the element's own volume is not relied on (stays at 1); the
 * output gain does that job instead.
 */

export interface SpeechChainControls {
  /** Build the graph the first time; resume the context every time. Never throws. */
  start: () => void
  /** Speech levelling on, or bypassed. Remembered until the graph exists. */
  setLevelling: (on: boolean) => void
  /** Final gain, 0–1: useVolume's fallback when the Pi has no system volume. */
  setGain: (gain: number) => void
}

interface Graph {
  chain: SpeechChain
  gain: GainNode
}

// Wrap the element and wire it. If anything after the wrap fails, the source
// goes straight to the speakers rather than nowhere, and the error is rethrown.
function wire(ctx: AudioContext, el: HTMLAudioElement): Graph {
  const source = ctx.createMediaElementSource(el)
  try {
    const chain = createSpeechChain(ctx, source)
    const gain = ctx.createGain()
    chain.output.connect(gain)
    gain.connect(ctx.destination)
    return { chain, gain }
  } catch (e) {
    source.connect(ctx.destination)
    throw e
  }
}

export function useSpeechChain(audioRef: React.RefObject<HTMLAudioElement | null>): SpeechChainControls {
  const ctxRef = useRef<AudioContext | null>(null)
  const graphRef = useRef<Graph | null>(null)
  // Set once anything has gone wrong: the podcast plays unprocessed from then
  // on, and it is logged once rather than on every play.
  const failedRef = useRef(false)
  const levellingRef = useRef(true)
  const gainRef = useRef(1)

  const fail = useCallback((why: string, e: unknown) => {
    if (failedRef.current) return
    failedRef.current = true
    console.error(`Speech chain: ${why}`, e)
  }, [])

  // The gain lands on the output gain once the element is wrapped, and on the
  // element itself until then (or if it never is).
  const applyGain = useCallback(() => {
    const el = audioRef.current
    const graph = graphRef.current
    if (graph) {
      graph.gain.gain.value = gainRef.current
      if (el) el.volume = 1
    } else if (el) {
      el.volume = gainRef.current
    }
  }, [audioRef])

  const start = useCallback(() => {
    const el = audioRef.current
    if (!el) return
    const existing = ctxRef.current
    if (existing) {
      existing.resume().catch(e => fail('the audio context would not resume', e))
      return
    }
    if (failedRef.current) return
    let ctx: AudioContext
    try {
      ctx = new AudioContext({ latencyHint: 'playback' })
    } catch (e) {
      fail('no audio context, playing unprocessed', e)
      return
    }
    ctxRef.current = ctx
    ctx.resume()
      .then(() => {
        if (ctx.state !== 'running') {
          // Nothing wrapped yet, so the element is still playing directly.
          ctxRef.current = null
          ctx.close().catch(() => {})
          throw new Error(`audio context is ${ctx.state}`)
        }
        graphRef.current = wire(ctx, el)
        graphRef.current.chain.setEnabled(levellingRef.current)
        applyGain()
      })
      .catch(e => fail('could not start, playing unprocessed', e))
  }, [audioRef, applyGain, fail])

  const setLevelling = useCallback((on: boolean) => {
    levellingRef.current = on
    graphRef.current?.chain.setEnabled(on)
  }, [])

  const setGain = useCallback((gain: number) => {
    gainRef.current = gain
    applyGain()
  }, [applyGain])

  // One object for the hook's life, so callers can depend on it.
  return useMemo(() => ({ start, setLevelling, setGain }), [start, setLevelling, setGain])
}

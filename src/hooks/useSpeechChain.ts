import { useCallback, useEffect, useMemo, useRef } from 'react'
import { contextOutcome, createSpeechChain, type SpeechChain } from '../lib/speechChain'
import { GAIN_SMOOTHING_S, RESUME_TIMEOUT_MS } from '../config/audio'

/**
 * The podcast's path out: <audio> -> speech chain -> output gain -> speakers.
 *
 * Built lazily by start(), which usePlayer calls on every play (a user gesture,
 * so the AudioContext is allowed to run). The element is wrapped only once the
 * context is known to be running: createMediaElementSource redirects the
 * element's sound into the graph for good, and a context that never starts
 * would leave the podcast silent. Until then, and if anything fails before the
 * wrap, the element plays straight to the speakers, unprocessed. If the chain
 * fails after the wrap, it plays unprocessed through the context, which is
 * still kept, resumed and watched as below.
 *
 * After the wrap the podcast can only be heard through the context, and an
 * element cannot be unwrapped. So a context that stops running while playing is
 * resumed, and one that will not run again (a resume that fails, or does not
 * land within RESUME_TIMEOUT_MS of a play, or a closed context) is given up on:
 * SPEECH_OFF_KEY is set and onUnrecoverable runs (usePlayer saves and reloads).
 * The reloaded page sees the flag and never builds the chain. It is in
 * sessionStorage, so a browser restart tries the chain again.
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

// Exists once the element is wrapped, whatever else failed: the context is then
// the only way the podcast is heard, so it is kept and watched. chain and gain
// are null when building them failed and the source went straight on.
interface Graph {
  ctx: AudioContext
  chain: SpeechChain | null
  gain: GainNode | null
}

// Set when the chain was given up on; read before building it. Survives a
// reload, not a browser restart.
const SPEECH_OFF_KEY = 'piclock-speech-off-this-boot'

function speechOffThisBoot(): boolean {
  try { return sessionStorage.getItem(SPEECH_OFF_KEY) !== null } catch { return false }
}

function markSpeechOffThisBoot() {
  try { sessionStorage.setItem(SPEECH_OFF_KEY, '1') } catch { /* the reload then tries the chain again */ }
}

// Wire an already wrapped element. Never throws: if the chain cannot be built
// the source goes through the output gain alone, and failing that straight to
// the speakers, rather than nowhere.
function wire(ctx: AudioContext, source: MediaElementAudioSourceNode): Graph {
  let gain: GainNode | null = null
  try {
    gain = ctx.createGain()
    gain.connect(ctx.destination)
    const chain = createSpeechChain(ctx, source)
    chain.output.connect(gain)
    return { ctx, chain, gain }
  } catch (e) {
    console.error('Speech chain: could not be built, playing unprocessed', e)
    try {
      if (gain) { source.connect(gain); return { ctx, chain: null, gain } }
    } catch { /* fall through to the speakers */ }
    source.connect(ctx.destination)
    return { ctx, chain: null, gain: null }
  }
}

// Resolves when resume() settles or after ms, whichever is first; never rejects.
function resumeWithin(ctx: AudioContext, ms: number): Promise<void> {
  return new Promise(done => {
    const timer = setTimeout(done, ms)
    ctx.resume().catch(() => {}).finally(() => { clearTimeout(timer); done() })
  })
}

export function useSpeechChain(
  audioRef: React.RefObject<HTMLAudioElement | null>,
  onUnrecoverable: () => void,
): SpeechChainControls {
  const ctxRef = useRef<AudioContext | null>(null)
  const graphRef = useRef<Graph | null>(null)
  // Set once anything has gone wrong before the wrap: the podcast plays
  // unprocessed from then on, and it is logged once rather than on every play.
  const failedRef = useRef(false)
  // Set once the chain is given up on after the wrap, so that happens once.
  const lostRef = useRef(false)
  const levellingRef = useRef(true)
  const gainRef = useRef(1)
  const onUnrecoverableRef = useRef(onUnrecoverable)
  useEffect(() => { onUnrecoverableRef.current = onUnrecoverable })

  const fail = useCallback((why: string, e: unknown) => {
    if (failedRef.current) return
    failedRef.current = true
    console.error(`Speech chain: ${why}`, e)
  }, [])

  const giveUp = useCallback((state: AudioContextState) => {
    if (lostRef.current) return
    lostRef.current = true
    console.error(`Speech chain: audio context is ${state} and will not run; reloading without it`)
    markSpeechOffThisBoot()
    onUnrecoverableRef.current()
  }, [])

  // After a resume on a wrapped element: give up unless the context runs.
  const check = useCallback((ctx: AudioContext) => {
    if (contextOutcome(ctx.state, true) === 'unrecoverable') giveUp(ctx.state)
  }, [giveUp])

  // The gain lands on the output gain once the element is wrapped, and on the
  // element itself until then (or if it never is). It glides, so a held
  // stepper does not click, except on the first landing, which must not start
  // from unity.
  const applyGain = useCallback((glide: boolean) => {
    const el = audioRef.current
    const graph = graphRef.current
    if (graph?.gain) {
      const param = graph.gain.gain
      if (glide) param.setTargetAtTime(gainRef.current, graph.ctx.currentTime, GAIN_SMOOTHING_S)
      else param.value = gainRef.current
      if (el) el.volume = 1
    } else if (el) {
      el.volume = gainRef.current
    }
  }, [audioRef])

  const build = useCallback((el: HTMLAudioElement) => {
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
        if (contextOutcome(ctx.state, false) === 'abandon') {
          // Nothing wrapped yet, so the element is still playing directly.
          ctxRef.current = null
          ctx.close().catch(() => {})
          throw new Error(`audio context is ${ctx.state}`)
        }
        // Throws if the element cannot be wrapped: then nothing is, and it
        // still plays directly. Past this line the context is kept for good.
        const source = ctx.createMediaElementSource(el)
        const graph = wire(ctx, source)
        graphRef.current = graph
        // A context that stops while the podcast plays is asked to run again.
        ctx.addEventListener('statechange', () => {
          if (ctx.state === 'closed') giveUp(ctx.state)
          else if (ctx.state !== 'running' && !el.paused) {
            ctx.resume().then(() => check(ctx), () => giveUp(ctx.state))
          }
        })
        graph.chain?.setEnabled(levellingRef.current)
        applyGain(false)
      })
      .catch(e => {
        // Once wrapped, the context stays: every play must still resume it.
        if (!graphRef.current) ctxRef.current = null
        fail('could not start, playing unprocessed', e)
      })
  }, [applyGain, check, fail, giveUp])

  const start = useCallback(() => {
    const el = audioRef.current
    if (!el || lostRef.current) return
    const graph = graphRef.current
    if (graph) {
      resumeWithin(graph.ctx, RESUME_TIMEOUT_MS).then(() => check(graph.ctx))
      return
    }
    const pending = ctxRef.current
    if (pending) {
      // Still on its first resume; nothing is wrapped yet.
      pending.resume().catch(() => {})
      return
    }
    if (failedRef.current || speechOffThisBoot()) return
    build(el)
  }, [audioRef, build, check])

  const setLevelling = useCallback((on: boolean) => {
    levellingRef.current = on
    graphRef.current?.chain?.setEnabled(on)
  }, [])

  const setGain = useCallback((gain: number) => {
    gainRef.current = gain
    applyGain(true)
  }, [applyGain])

  // One object for the hook's life, so callers can depend on it.
  return useMemo(() => ({ start, setLevelling, setGain }), [start, setLevelling, setGain])
}

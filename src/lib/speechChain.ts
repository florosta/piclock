import { HIGH_PASS_HZ, HIGH_PASS_Q_DB, LEVELLER, LIMITER, MAKEUP_GAIN, type CompressorSettings } from '../config/audio'

/**
 * The speech chain: high-pass -> leveller -> makeup gain -> limiter, between a
 * source and an output junction. Spoken word comes up, loud moments inside the
 * podcast (stings, music) come down. Every number is in config/audio.ts.
 *
 * The processing nodes are wired once, here. Enabling and bypassing only moves
 * the source's one connection: into the chain's input, or straight to the
 * output. The caller connects the output onward.
 */

export interface SpeechChain {
  input: AudioNode    // where the processing starts
  output: AudioNode   // where processed (or bypassed) sound leaves
  setEnabled: (on: boolean) => void
}

function compressor(ctx: AudioContext, settings: CompressorSettings): DynamicsCompressorNode {
  const node = ctx.createDynamicsCompressor()
  node.threshold.value = settings.thresholdDb
  node.knee.value = settings.kneeDb
  node.ratio.value = settings.ratio
  node.attack.value = settings.attackS
  node.release.value = settings.releaseS
  return node
}

export function createSpeechChain(ctx: AudioContext, source: AudioNode): SpeechChain {
  const highPass = ctx.createBiquadFilter()
  highPass.type = 'highpass'
  highPass.frequency.value = HIGH_PASS_HZ
  highPass.Q.value = HIGH_PASS_Q_DB
  const leveller = compressor(ctx, LEVELLER)
  const makeup = ctx.createGain()
  makeup.gain.value = MAKEUP_GAIN
  const limiter = compressor(ctx, LIMITER)
  const output = ctx.createGain()

  highPass.connect(leveller)
  leveller.connect(makeup)
  makeup.connect(limiter)
  limiter.connect(output)

  // Where the source currently feeds, so a change disconnects exactly that
  // and a repeat changes nothing.
  let target: AudioNode | null = null
  const setEnabled = (on: boolean) => {
    const next = on ? highPass : output
    if (next === target) return
    if (target) source.disconnect(target)
    source.connect(next)
    target = next
  }
  setEnabled(true)

  return { input: highPass, output, setEnabled }
}

/**
 * What to do with the audio context after asking it to resume. Before the
 * element is wrapped, only a running context is wrapped: otherwise the chain is
 * abandoned and the element keeps playing directly. After the wrap the element
 * can only be heard through the context, so a context that is not running is
 * unrecoverable (the caller reloads without the chain).
 */
export type ContextOutcome = 'wrap' | 'abandon' | 'ok' | 'unrecoverable'

export function contextOutcome(state: AudioContextState, wrapped: boolean): ContextOutcome {
  const running = state === 'running'
  if (wrapped) return running ? 'ok' : 'unrecoverable'
  return running ? 'wrap' : 'abandon'
}

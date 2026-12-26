/** Pure: the day's opening music and a clip of the voice → the opening with her in it. */
import { RISE_FROM_DB } from '../../src/config/alarmSound.ts'
import { VOICE_FROM_S, VOICE_LEVEL_DB, VOICE_PEAK } from '../../src/config/voice.ts'
import { RATE, riseFrom } from '../alarm/synth.ts'

export interface Audio { rate: number; channels: Float64Array[] }

/** 16-bit PCM only, which is all that Piper and the composer write. */
export function readWav(buf: Buffer): Audio {
  if (buf.toString('latin1', 0, 4) !== 'RIFF') throw new Error('not a WAV')
  let count = 0, rate = 0
  for (let at = 12; at + 8 <= buf.length;) {
    const id = buf.toString('latin1', at, at + 4), size = buf.readUInt32LE(at + 4), body = at + 8
    if (id === 'fmt ') {
      count = buf.readUInt16LE(body + 2)
      rate = buf.readUInt32LE(body + 4)
      if (buf.readUInt16LE(body + 14) !== 16) throw new Error('not a 16-bit WAV')
    }
    if (id === 'data') {
      if (!count) break
      const frames = Math.floor(Math.min(size, buf.length - body) / (2 * count))
      const channels = Array.from({ length: count }, (_, c) =>
        Float64Array.from({ length: frames }, (_, i) => buf.readInt16LE(body + 2 * (i * count + c)) / 32768))
      return { rate, channels }
    }
    at = body + size + (size % 2)
  }
  throw new Error('no sound in the WAV')
}

/** Windowed sinc: a straight line between samples would dull her consonants. Upwards only. */
export function resample(x: Float64Array, from: number, to: number): Float64Array {
  if (from === to) return x
  const reach = 8
  return Float64Array.from({ length: Math.floor((x.length * to) / from) }, (_, i) => {
    const at = (i * from) / to, base = Math.floor(at)
    let sum = 0
    for (let k = Math.max(0, base - reach + 1); k <= Math.min(x.length - 1, base + reach); k++) {
      const d = at - k
      sum += x[k] * (d === 0 ? 1 : (Math.sin(Math.PI * d) / (Math.PI * d)) * (0.5 + 0.5 * Math.cos((Math.PI * d) / reach)))
    }
    return sum
  })
}

/** `music` is the opening before its rise. It is held down until she finishes, then rises as usual. */
export function mixOpening(music: Audio, clip: Audio, riseSeconds: number): [Float64Array, Float64Array] {
  if (music.rate !== RATE || music.channels.length !== 2) throw new Error('not one of our openings')
  const voice = resample(clip.channels[0], clip.rate, RATE)
  let energy = 0, peak = 0
  for (const v of voice) { energy += v * v; peak = Math.max(peak, Math.abs(v)) }
  if (peak === 0) throw new Error('the voice is silent')
  const gain = Math.min(10 ** (VOICE_LEVEL_DB / 20) / Math.sqrt(energy / voice.length), VOICE_PEAK / peak)

  const from = Math.floor(VOICE_FROM_S * RATE), until = from + voice.length
  const [left, right] = music.channels.map(c => c.slice())
  if (until > left.length) throw new Error('the voice is longer than the music')
  const held = 10 ** (RISE_FROM_DB / 20)
  for (const channel of [left, right]) {
    for (let i = 0; i < until; i++) channel[i] *= held
    for (let i = 0; i < voice.length; i++) channel[from + i] += voice[i] * gain
  }
  riseFrom([left.subarray(until), right.subarray(until)], RISE_FROM_DB, riseSeconds)
  return [left, right]
}

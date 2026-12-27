/** Turns strikes into sound: soft bowls, a small room, and a mix a small speaker can play. */
import { random } from '../../src/lib/random.ts'
import type { Score, Strike } from './compose.ts'

/** Nothing here reaches 4 kHz, so half the usual rate halves the Pi's work. */
export const RATE = 24_000
const PEAK = 0.4                          // leaves a small speaker headroom
const SOFTEN_S = 0.045                    // the strike's padded attack
/** Whole-number overtones, so chords line up: [multiple, level, how much faster it fades]. */
const OVERTONES = [[1, 1, 1], [2, 0.38, 1.7], [3, 0.13, 3], [4, 0.05, 5]]
const SHIMMER_HZ = 0.45, SHIMMER = 0.45
const ROOM = { seconds: 2.2, level: 0.16 }

export type Stereo = [Float64Array, Float64Array]

function addStrike([left, right]: Stereo, s: Strike) {
  const start = Math.round(s.at * RATE)
  const length = Math.min(Math.floor(s.seconds * RATE), left.length - start)
  if (length <= 0) return
  const note = new Float64Array(length)
  for (const [multiple, level, fade] of OVERTONES) {
    const hz = s.hz * multiple
    let gain = level / (1 + SHIMMER)
    if (multiple > 1) gain *= (s.brightness * 0.8) / (1 + (hz / 1100) ** 2)
    gain /= (1 + (hz / 1500) ** 4) ** 0.25
    const shrink = Math.exp((-s.decay * fade) / RATE)
    for (const [f, g] of [[hz, gain], [hz + SHIMMER_HZ, gain * SHIMMER]]) {
      // A decaying rotation: one sine without calling Math.sin per sample.
      const c = Math.cos((2 * Math.PI * f) / RATE) * shrink, d = Math.sin((2 * Math.PI * f) / RATE) * shrink
      let x = g, y = 0
      for (let i = 0; i < length; i++) {
        note[i] += y;
        [x, y] = [x * c - y * d, x * d + y * c]
      }
    }
  }
  const attack = Math.floor(SOFTEN_S * RATE), release = Math.floor(0.4 * RATE)
  const l = s.gain * Math.sqrt((1 - s.pan) / 2), r = s.gain * Math.sqrt((1 + s.pan) / 2)
  for (let i = 0; i < length; i++) {
    let v = note[i]
    if (i < attack) v *= 0.5 - 0.5 * Math.cos((Math.PI * i) / attack)
    if (length - i < release) v *= (length - i) / release
    left[start + i] += v * l
    right[start + i] += v * r
  }
}

/** Fourth-order Linkwitz-Riley: two passes of a second-order Butterworth. */
function filter(x: Float64Array, kind: 'high' | 'low', hz: number) {
  const w = (2 * Math.PI * hz) / RATE, cos = Math.cos(w), alpha = Math.sin(w) / Math.SQRT2, a0 = 1 + alpha
  const b1 = (kind === 'low' ? 1 - cos : -(1 + cos)) / a0, b0 = (kind === 'low' ? b1 : -b1) / 2
  const a1 = (-2 * cos) / a0, a2 = (1 - alpha) / a0
  for (let pass = 0; pass < 2; pass++) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0
    for (let i = 0; i < x.length; i++) {
      const v = x[i], y = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2
      x2 = x1; x1 = v; y2 = y1; y1 = y
      x[i] = y
    }
  }
}

/** In-place radix-2 FFT; the length is a power of two. */
function fft(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] }
  }
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2)
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n)
    sin[i] = (inverse ? 1 : -1) * Math.sin((2 * Math.PI * i) / n)
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2, stride = n / size
    for (let i = 0; i < n; i += size) {
      for (let j = 0; j < half; j++) {
        const a = i + j, b = a + half, c = cos[j * stride], s = sin[j * stride]
        const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c
        re[b] = re[a] - x; im[b] = im[a] - y
        re[a] += x; im[a] += y
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n }
}

/** x convolved with h, cut to x's length: overlap-add. */
export function convolve(x: Float64Array, h: Float64Array): Float64Array {
  let size = 1
  while (size < h.length * 2) size *= 2
  const block = size - h.length + 1
  const hr = new Float64Array(size), hi = new Float64Array(size)
  hr.set(h)
  fft(hr, hi)
  const out = new Float64Array(x.length)
  for (let at = 0; at < x.length; at += block) {
    const re = new Float64Array(size), im = new Float64Array(size)
    re.set(x.subarray(at, at + block))
    fft(re, im)
    for (let i = 0; i < size; i++) {
      const r = re[i] * hr[i] - im[i] * hi[i]
      im[i] = re[i] * hi[i] + im[i] * hr[i]
      re[i] = r
    }
    fft(re, im, true)
    for (let i = 0; i < size && at + i < out.length; i++) out[at + i] += re[i]
  }
  return out
}

function addRoom(mix: Stereo) {
  const rng = random(7)
  for (const channel of mix) {
    const tail = new Float64Array(Math.floor(ROOM.seconds * RATE))
    for (let i = 0; i < tail.length; i++) tail[i] = Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())
    filter(tail, 'high', 200)
    filter(tail, 'low', 2500)
    let energy = 0
    for (let i = 0; i < tail.length; i++) { tail[i] *= Math.exp((-6.9 * i) / tail.length); energy += tail[i] ** 2 }
    const level = ROOM.level / Math.sqrt(energy)
    const wet = convolve(channel, tail)
    for (let i = 0; i < channel.length; i++) channel[i] += wet[i] * level
  }
}

/** Evens out the moments when many bowls ring together. */
function level([left, right]: Stereo) {
  const hop = Math.floor(0.05 * RATE), n = Math.ceil(left.length / hop) + 1
  const peaks = new Float64Array(n)
  for (let i = 0; i < left.length; i++) {
    const k = Math.floor(i / hop)
    peaks[k] = Math.max(peaks[k], Math.abs(left[i]), Math.abs(right[i]))
  }
  const around = (a: Float64Array, i: number) => Array.from({ length: 9 }, (_, j) => a[Math.min(n - 1, Math.max(0, i + j - 4))])
  const held = peaks.map((_, i) => Math.max(...around(peaks, i)))
  const smooth = held.map((_, i) => around(held, i).reduce((a, b) => a + b) / 9)
  const threshold = 0.45 * smooth.reduce((a, b) => Math.max(a, b), 0)
  const gains = smooth.map(e => (e > threshold ? (threshold / e) ** 0.6 : 1))
  for (let i = 0; i < left.length; i++) {
    const at = Math.max(0, i / hop - 0.5), k = Math.min(n - 2, Math.floor(at)), f = Math.min(1, at - k)
    const g = gains[k] * (1 - f) + gains[k + 1] * f
    left[i] *= g
    right[i] *= g
  }
}

export function render(score: Score): Stereo {
  const length = Math.ceil(score.seconds * RATE)
  const mix: Stereo = [new Float64Array(length), new Float64Array(length)]
  for (const s of score.strikes) addStrike(mix, s)
  addRoom(mix)
  for (const channel of mix) { filter(channel, 'high', 110); filter(channel, 'low', 3500) }
  level(mix)
  let peak = 0
  for (const channel of mix) for (const v of channel) peak = Math.max(peak, Math.abs(v))
  const fade = Math.floor(0.4 * RATE)
  for (const channel of mix) {
    for (let i = 0; i < length; i++) channel[i] *= (PEAK / (peak || 1)) * Math.min(1, (length - i) / fade)
  }
  return mix
}

/** Rises evenly to the ear: a steady number of dB each second. */
export function riseFrom(mix: Stereo, db: number, seconds: number) {
  const n = Math.min(mix[0].length, Math.floor(seconds * RATE))
  for (const channel of mix) for (let i = 0; i < n; i++) channel[i] *= 10 ** ((db * (1 - i / n)) / 20)
}

export function wav([left, right]: Stereo): Buffer {
  const data = left.length * 4, buf = Buffer.alloc(44 + data)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + data, 4); buf.write('WAVEfmt ', 8)
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22)
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34)
  buf.write('data', 36); buf.writeUInt32LE(data, 40)
  for (let i = 0; i < left.length; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), 44 + i * 4)
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), 46 + i * 4)
  }
  return buf
}

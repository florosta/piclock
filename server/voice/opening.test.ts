import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RATE, wav } from '../alarm/synth.ts'
import { mixOpening, readWav, resample } from './opening.ts'

const flat = (seconds: number, level: number) => new Float64Array(Math.round(seconds * RATE)).fill(level)
const tone = (seconds: number, rate: number, level = 0.9) =>
  Float64Array.from({ length: seconds * rate }, (_, i) => level * Math.sin((2 * Math.PI * 440 * i) / rate))
const music = { rate: RATE, channels: [flat(30, 0.4), flat(30, 0.4)] }
const loudest = (x: Float64Array) => x.reduce((a, b) => Math.max(a, Math.abs(b)), 0)

test('readWav: reads back what the composer writes, and refuses anything else', () => {
  const { rate, channels } = readWav(wav([Float64Array.of(0, 0.5), Float64Array.of(-0.5, 0)]))
  assert.equal(rate, RATE)
  assert.deepEqual(channels.map(c => [...c].map(v => Math.round(v * 100) / 100)), [[0, 0.5], [-0.5, 0]])
  assert.throws(() => readWav(Buffer.from('nonsense, not a sound at all')))
})

test('resample: the same tone at another rate', () => {
  const out = resample(tone(1, 22050), 22050, RATE), want = tone(1, RATE)
  assert.equal(out.length, RATE)
  const middle = out.subarray(100, -100).map((v, i) => v - want[i + 100])
  assert.ok(loudest(middle) < 0.01)
})

test('mixOpening: quiet music until she ends, then the rise', () => {
  const [left] = mixOpening(music, { rate: 22050, channels: [tone(8, 22050)] }, 12)
  const at = (s: number) => left[Math.round(s * RATE)]
  assert.ok(Math.abs(at(1) - 0.4 * 10 ** (-18 / 20)) < 1e-6)
  assert.ok(at(10.6) < 0.06, 'still quiet just after her')
  assert.ok(at(16) > at(12) && at(12) > at(11))
  assert.ok(Math.abs(at(23) - 0.4) < 1e-6)
  const voiced = loudest(left.subarray(3 * RATE, 10 * RATE))
  assert.ok(voiced > 0.15 && voiced < 0.8)
  assert.equal(music.channels[0][0], 0.4)
})

test('mixOpening: a silent or endless clip is refused', () => {
  assert.throws(() => mixOpening(music, { rate: RATE, channels: [flat(3, 0)] }, 12), /silent/)
  assert.throws(() => mixOpening(music, { rate: RATE, channels: [tone(40, RATE)] }, 12), /longer/)
})

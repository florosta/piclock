import { test } from 'node:test'
import assert from 'node:assert/strict'
import { convolve, RATE, render, riseFrom, wav } from './synth.ts'

const strike = { at: 0.1, hz: 440, gain: 1, pan: 0, seconds: 2, decay: 1, brightness: 1 }
const crossings = (x: Float64Array, from: number, to: number) => {
  let n = 0
  for (let i = from + 1; i < to; i++) if (x[i - 1] < 0 && x[i] >= 0) n++
  return n
}

test('a strike sounds at its pitch, and never near full level', () => {
  const [left, right] = render({ strikes: [strike], seconds: 3 })
  assert.equal(left.length, 3 * RATE)
  assert.ok(Math.abs(crossings(left, RATE / 2, RATE) / 0.5 - 440) < 6)
  const peak = [...left, ...right].reduce((a, b) => Math.max(a, Math.abs(b)), 0)
  assert.ok(peak > 0.3 && peak <= 0.4001, `${peak}`)
})

test('convolve matches the long way round, across blocks', () => {
  const x = Float64Array.from({ length: 300 }, (_, i) => Math.sin(i * i))
  const h = Float64Array.from({ length: 40 }, (_, i) => Math.cos(i * 3) / (i + 1))
  convolve(x, h).forEach((v, n) => {
    let want = 0
    for (let k = 0; k < h.length && k <= n; k++) want += h[k] * x[n - k]
    assert.ok(Math.abs(v - want) < 1e-9)
  })
})

test('the rise starts quiet and leaves the rest alone', () => {
  const flat = () => new Float64Array(3 * RATE).fill(0.4)
  const mix: [Float64Array, Float64Array] = [flat(), flat()]
  riseFrom(mix, -20, 2)
  assert.ok(Math.abs(mix[0][0] - 0.04) < 1e-9)
  assert.ok(mix[0][RATE] > 0.04 && mix[0][RATE] < 0.4)
  assert.equal(mix[1][2 * RATE], 0.4)
})

test('wav: a header a player can read', () => {
  const file = wav([new Float64Array(10).fill(2), new Float64Array(10)])
  assert.equal(file.length, 44 + 40)
  assert.equal(file.toString('latin1', 0, 4) + file.toString('latin1', 8, 12), 'RIFFWAVE')
  assert.equal(file.readInt16LE(44), 32767)
})

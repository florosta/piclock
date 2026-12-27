import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NEAR_BLACK } from '../config/colours.ts'
import { pairAt, stillPairAt } from './colours.ts'
import { fillAt, minuteOf, msToNextSecond } from './fill.ts'

test('fills a row a second, and the next minute starts from the colour it ended in', () => {
  const at = (s: number, m = 0) => fillAt(new Date(2026, 0, 1, 12, m, s), false)
  assert.deepEqual([at(0).line, at(30).line, at(59).line], [720, 360, 12])
  assert.deepEqual(at(0).above, pairAt(720))
  assert.deepEqual(at(0).below, pairAt(721))
  assert.deepEqual(at(59).below, at(0, 1).above)
})

test('the fill runs on through midnight', () => {
  const before = fillAt(new Date(2026, 0, 1, 23, 59, 59), false)
  const after = fillAt(new Date(2026, 0, 2, 0, 0, 0), false)
  assert.deepEqual([before.line, after.line], [12, 720])
  assert.deepEqual(before.below, after.above)
})

test('still: one light colour, nothing filled', () => {
  const f = fillAt(new Date(2026, 0, 1, 3, 5, 40), true)
  assert.equal(f.line, 720)
  assert.deepEqual(f.above, stillPairAt(185))
  assert.deepEqual(f.below, f.above)
  assert.equal(f.above.ink, NEAR_BLACK)
})

test('msToNextSecond: lands just after the second turns, wherever it is asked from', () => {
  for (const ms of [0, 1, 4, 500, 996, 999]) {
    const wait = msToNextSecond(1_798_000_000_000 + ms)
    const past = (ms + wait) % 1000
    assert.ok(past > 0 && past < 20, `from ${ms}: ${past} past`)
    assert.ok(wait > 0 && wait < 1020, `from ${ms}: waits ${wait}`)
  }
})

test('minuteOf: the minute of the day', () => {
  assert.equal(minuteOf(new Date(2026, 0, 1, 0, 0, 59)), 0)
  assert.equal(minuteOf(new Date(2026, 0, 1, 23, 59)), 1439)
})

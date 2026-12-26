import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isNight, screenLevel } from './screen.ts'

const at = (h: number, m = 0) => new Date(2027, 0, 1, h, m)

test('isNight: 21:00 up to 07:00, across midnight', () => {
  assert.deepEqual([at(20, 59), at(21), at(0), at(6, 59), at(7)].map(isNight), [false, true, true, true, false])
})

test('screenLevel: an alarm is lit even at night, asleep', () => {
  const base = { ringing: false, asleep: false, night: false, day: 20, dark: 1 }
  assert.equal(screenLevel(base), 20)
  assert.equal(screenLevel({ ...base, asleep: true }), 2)
  assert.equal(screenLevel({ ...base, night: true }), 1)
  assert.equal(screenLevel({ ...base, night: true, asleep: true }), 1)
  assert.equal(screenLevel({ ...base, night: true, asleep: true, ringing: true }), 20)
})

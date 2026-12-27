import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isNight, screenLevel } from './screen.ts'

const at = (h: number, m = 0) => new Date(2027, 0, 1, h, m)

test('isNight: across midnight, from the first minute up to the second', () => {
  const night = (d: Date) => isNight(d, '21:30', '06:45')
  assert.deepEqual([at(21, 29), at(21, 30), at(23, 59), at(0), at(6, 44), at(6, 45), at(12)].map(night),
    [false, true, true, true, true, false, false])
  assert.equal(night(new Date(2027, 0, 1, 21, 29, 59)), false)
  assert.equal(night(new Date(2027, 0, 1, 6, 44, 59)), true)
})

test('isNight: within a day, within an hour, and never', () => {
  const minutes = (from: string, to: string) =>
    Array.from({ length: 24 * 60 }, (_, m) => m).filter(m => isNight(at(0, m), from, to))
  assert.deepEqual(minutes('01:10', '01:14'), [70, 71, 72, 73])
  assert.deepEqual(minutes('23:58', '00:02'), [0, 1, 1438, 1439])
  assert.equal(minutes('01:14', '01:10').length, 24 * 60 - 4)
  assert.deepEqual(minutes('07:05', '07:05'), [])
})

test('screenLevel: an alarm is lit even at night, asleep', () => {
  const base = { ringing: false, asleep: false, night: false, day: 20, dark: 1 }
  assert.equal(screenLevel(base), 20)
  assert.equal(screenLevel({ ...base, asleep: true }), 2)
  assert.equal(screenLevel({ ...base, night: true }), 1)
  assert.equal(screenLevel({ ...base, night: true, asleep: true }), 1)
  assert.equal(screenLevel({ ...base, night: true, asleep: true, ringing: true }), 20)
})

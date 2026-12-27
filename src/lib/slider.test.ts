import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LIMITS } from '../config/settings.ts'
import { filled, slidTo } from './slider.ts'

const { alarmVolume, sleepTimerMinutes, snoozeMinutes } = LIMITS

test('slidTo: goes from where it is, by as much as the finger has', () => {
  assert.equal(slidTo(80, 0, 800, alarmVolume), 80)
  assert.equal(slidTo(80, 200, 800, alarmVolume), 90)
  assert.equal(slidTo(80, -200, 800, alarmVolume), 70)
})

test('slidTo: stops at both ends', () => {
  assert.equal(slidTo(80, 5000, 800, alarmVolume), 100)
  assert.equal(slidTo(80, -5000, 800, alarmVolume), 60)
})

test('slidTo: only ever on a step: whole minutes for the snooze, fives for the sleep timer', () => {
  const every = (from: number, limit: typeof snoozeMinutes) =>
    [...new Set(Array.from({ length: 1601 }, (_, i) => slidTo(from, i - 800, 800, limit)))]
  assert.deepEqual(every(9, snoozeMinutes), Array.from({ length: 30 }, (_, i) => i + 1))
  assert.deepEqual(every(15, sleepTimerMinutes), Array.from({ length: 12 }, (_, i) => 5 * (i + 1)))
})

test('filled: none at the least, all at the most', () => {
  assert.deepEqual([60, 85, 100].map(value => filled(value, alarmVolume)), [0, 0.625, 1])
})

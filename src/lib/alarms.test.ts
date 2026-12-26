import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findNextAlarm, isDue, lastOccurrence, nextAlarmLabel, nextOccurrence } from './alarms.ts'
import type { Alarm } from '../types.ts'

const alarm = (over: Partial<Alarm> = {}): Alarm =>
  ({ id: 'a', time: '07:30', days: [1, 2, 3, 4, 5], enabled: true, ...over })

// 2027-01-01 is a Friday.
const at = (day: number, h: number, m: number, s = 0) => new Date(2027, 0, day, h, m, s)

test('nextOccurrence: later today, else the next day it runs', () => {
  assert.deepEqual(nextOccurrence(alarm(), at(1, 7, 0)), at(1, 7, 30))
  assert.deepEqual(nextOccurrence(alarm(), at(1, 7, 30)), at(4, 7, 30))
  assert.deepEqual(nextOccurrence(alarm({ days: [5] }), at(1, 8, 0)), at(8, 7, 30))
  assert.deepEqual(nextOccurrence(alarm({ days: [] }), at(1, 8, 0)), at(2, 7, 30))
})

test('lastOccurrence: looks back across midnight and the weekend', () => {
  assert.deepEqual(lastOccurrence(alarm(), at(3, 12, 0)), at(1, 7, 30))
  assert.deepEqual(lastOccurrence(alarm({ time: '23:50', days: [5] }), at(2, 0, 10)), at(1, 23, 50))
})

test('isDue: from its time until an hour after', () => {
  assert.equal(isDue(alarm(), at(1, 7, 29, 59), 0), false)
  assert.equal(isDue(alarm(), at(1, 7, 30), 0), true)
  assert.equal(isDue(alarm(), at(1, 8, 30), 0), true)
  assert.equal(isDue(alarm(), at(1, 8, 31), 0), false)
})

test('isDue: not when off, on another day, or already rung or set since', () => {
  assert.equal(isDue(alarm({ enabled: false }), at(1, 7, 30), 0), false)
  assert.equal(isDue(alarm(), at(2, 7, 30), 0), false)
  assert.equal(isDue(alarm(), at(1, 7, 45), at(1, 7, 30, 5).getTime()), false)
})

test('findNextAlarm: the soonest enabled one', () => {
  const alarms = [alarm({ id: 'late', time: '09:00' }), alarm({ id: 'off', time: '06:00', enabled: false }), alarm()]
  assert.equal(findNextAlarm(alarms, at(1, 5, 0))?.alarm.id, 'a')
  assert.equal(findNextAlarm([], at(1, 5, 0)), null)
})

test('nextAlarmLabel: names the day once it is 24 hours off or more', () => {
  const label = (now: Date) => nextAlarmLabel(findNextAlarm([alarm()], now)!, now)
  assert.equal(label(at(1, 22, 0)), 'Mon 07:30')
  assert.equal(label(at(3, 22, 0)), '07:30')
})

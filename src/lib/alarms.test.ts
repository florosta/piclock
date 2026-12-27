import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daysText, findNextAlarm, isDue, lastOccurrence, minuteStepped, nextAlarmTime, nextOccurrence, snoozedOn, timeText } from './alarms.ts'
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

test('findNextAlarm: a snooze that ends sooner, or as an alarm rings, comes first', () => {
  const alarms = [alarm()]
  const next = (minute: number) => findNextAlarm(alarms, at(1, 7, 0), { alarm: alarm({ id: 's', time: '06:55' }), until: at(1, 7, minute).getTime() })
  assert.equal(next(4)?.alarm.id, 's')
  assert.deepEqual(next(4)?.at, at(1, 7, 4))
  assert.equal(next(30)?.alarm.id, 's')
  assert.equal(next(31)?.alarm.id, 'a')
  assert.equal(findNextAlarm([], at(1, 7, 0), { alarm: alarm(), until: at(1, 7, 4).getTime() })?.at.getMinutes(), 4)
})

test('nextAlarmTime: a snooze reads as when it ends, not as what its alarm was set for', () => {
  const now = at(1, 7, 31)
  const next = findNextAlarm([alarm()], now, { alarm: alarm(), until: at(1, 7, 39, 40).getTime() })!
  assert.deepEqual(nextAlarmTime(next, now), { time: '07:39', day: null })
})

test('snoozedOn: the snoozed alarm is on, though a one-off has turned itself off', () => {
  const off = alarm({ enabled: false }), other = alarm({ id: 'b', enabled: false })
  assert.deepEqual(snoozedOn([off, other], { alarm: off, until: 0 }), [alarm(), other])
  assert.deepEqual(snoozedOn([off, other], null), [off, other])
})

test('nextAlarmTime: names the day once it is 24 hours off or more', () => {
  const next = (now: Date) => nextAlarmTime(findNextAlarm([alarm()], now)!, now)
  assert.deepEqual(next(at(1, 22, 0)), { time: '07:30', day: 1 })
  assert.deepEqual(next(at(3, 22, 0)), { time: '07:30', day: null })
})

test('daysText: a word for the usual sets, else the days from Monday, whatever order they were chosen in', () => {
  assert.equal(daysText([]), 'Once')
  assert.equal(daysText([5, 1, 2, 4, 3]), 'Weekdays')
  assert.equal(daysText([0, 6]), 'Weekends')
  assert.equal(daysText([0, 1, 2, 3, 4, 5, 6]), 'Every day')
  assert.equal(daysText([5, 1, 3]), 'Mon Wed Fri')
  assert.equal(daysText([0, 1]), 'Mon Sun')
  assert.equal(daysText([1, 2, 3, 4, 6]), 'Mon Tue Wed Thu Sat')
})

test('timeText: two digits each', () => {
  assert.deepEqual([timeText(0, 0), timeText(7, 5), timeText(23, 59)], ['00:00', '07:05', '23:59'])
})

test('minuteStepped: in fives, round the hour', () => {
  assert.deepEqual([minuteStepped(30, 1), minuteStepped(30, -1)], [35, 25])
  assert.deepEqual([minuteStepped(55, 1), minuteStepped(0, -1)], [0, 55])
})

test('minuteStepped: from a minute that is not a five, to the next five that way', () => {
  assert.deepEqual([minuteStepped(47, 1), minuteStepped(47, -1)], [50, 45])
  assert.deepEqual([minuteStepped(58, 1), minuteStepped(2, -1)], [0, 0])
})

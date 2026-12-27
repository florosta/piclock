import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_SETTINGS, LIMITS } from '../config/settings.ts'
import { parseSettings, readSaved, stepped } from './settings.ts'

test('parseSettings: takes any of the fields, and leaves out what it does not know', () => {
  assert.deepEqual(parseSettings({ snoozeMinutes: 5, alarmVoice: false, other: 1 }), { snoozeMinutes: 5, alarmVoice: false })
  assert.deepEqual(parseSettings({ colonPulse: false }), { colonPulse: false })
  assert.deepEqual(parseSettings({}), {})
})

test('parseSettings: one bad value refuses the whole change', () => {
  const bad = [null, 'x', [], { alarmVolume: 59 }, { alarmVolume: 101 }, { alarmVolume: '85' }, { alarmVolume: NaN },
    { snoozeMinutes: 0 }, { snoozeMinutes: 2.5 }, { sleepTimerMinutes: 7 }, { nightFrom: 24 }, { dayBrightness: 0 },
    { alarmVoice: 'off' }, { colonPulse: 1 }, { accentColor: 'red' }, { clockFace: 'gone' }, { snoozeMinutes: 5, nightTo: -1 }]
  for (const body of bad) assert.equal(parseSettings(body), null, JSON.stringify(body))
})

test('readSaved: a bad value is dropped and the rest kept', () => {
  assert.deepEqual(readSaved({ clockFace: 'gone', snoozeMinutes: 5 }), { snoozeMinutes: 5 })
  for (const data of [null, 'x', []]) assert.deepEqual(readSaved(data), {})
})

test('every default is allowed', () => assert.deepEqual(parseSettings(DEFAULT_SETTINGS), DEFAULT_SETTINGS))

test('stepped: moves by the step and stops at the ends', () => {
  const limit = LIMITS.sleepTimerMinutes
  assert.deepEqual([stepped(15, 1, limit), stepped(60, 1, limit), stepped(5, -1, limit)], [20, 60, 5])
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_SETTINGS, LIMITS } from '../config/settings.ts'
import { parseSettings, readSaved, stepped } from './settings.ts'

test('parseSettings: takes any of the fields, and leaves out what it does not know', () => {
  assert.deepEqual(parseSettings({ snoozeMinutes: 5, alarmVoice: false, other: 1 }), { snoozeMinutes: 5, alarmVoice: false })
  assert.deepEqual(parseSettings({}), {})
})

test('parseSettings: one bad value refuses the whole change', () => {
  const bad = [null, 'x', [], { alarmVolume: 59 }, { alarmVolume: 101 }, { alarmVolume: '85' }, { alarmVolume: NaN },
    { snoozeMinutes: 0 }, { snoozeMinutes: 2.5 }, { sleepTimerMinutes: 7 }, { nightFrom: 21 }, { nightFrom: '24:00' }, { nightFrom: '7:00' }, { nightTo: '07:60' }, { dayBrightness: 0 },
    { alarmVoice: 'off' }, { snoozeMinutes: 5, nightTo: 'late' }]
  for (const body of bad) assert.equal(parseSettings(body), null, JSON.stringify(body))
})

test('readSaved: a bad value is dropped and the rest kept', () => {
  assert.deepEqual(readSaved({ alarmVolume: 20, snoozeMinutes: 5 }), { snoozeMinutes: 5 })
  for (const data of [null, 'x', []]) assert.deepEqual(readSaved(data), {})
})

test('night is kept to the minute; whole hours from an older version are dropped', () => {
  assert.deepEqual(parseSettings({ nightFrom: '21:35', nightTo: '00:00' }), { nightFrom: '21:35', nightTo: '00:00' })
  assert.deepEqual(readSaved({ nightFrom: 22, nightTo: 6, snoozeMinutes: 5 }), { snoozeMinutes: 5 })
})

test('settings saved by the old clock load, without its face, colour and colon', () => {
  const old = { clockFace: 'alien-block', accentColor: '#e87272', colonPulse: false, snoozeMinutes: 5 }
  assert.deepEqual(readSaved(old), { snoozeMinutes: 5 })
  assert.deepEqual(parseSettings(old), { snoozeMinutes: 5 })
})

test('the side bar and the panels in colour: off unless asked, and on or off', () => {
  assert.equal(DEFAULT_SETTINGS.sideBarColour, false)
  assert.deepEqual(parseSettings({ sideBarColour: true }), { sideBarColour: true })
  assert.equal(parseSettings({ sideBarColour: 'on' }), null)
  assert.equal(DEFAULT_SETTINGS.panelColour, false)
  assert.deepEqual(parseSettings({ panelColour: true }), { panelColour: true })
  assert.equal(parseSettings({ panelColour: 'on' }), null)
})

test('digitGap: Thin unless asked, and only a size that is on the rows', () => {
  assert.equal(DEFAULT_SETTINGS.digitGap, 12)
  for (const digitGap of [0, 12, 24, 36]) assert.deepEqual(parseSettings({ digitGap }), { digitGap })
  for (const digitGap of [6, 48, -12, '12']) assert.equal(parseSettings({ digitGap }), null, String(digitGap))
})

test('every default is allowed', () => assert.deepEqual(parseSettings(DEFAULT_SETTINGS), DEFAULT_SETTINGS))

test('stepped: moves by the step and stops at the ends', () => {
  const limit = LIMITS.sleepTimerMinutes
  assert.deepEqual([stepped(15, 1, limit), stepped(60, 1, limit), stepped(5, -1, limit)], [20, 60, 5])
})

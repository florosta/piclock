import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DEFAULT_SETTINGS } from '../src/config/settings.ts'
import { createSettings } from './settings.ts'

/** boot() is a server start; calling it again is a restart. */
function setup(t: TestContext) {
  t.mock.method(console, 'error', () => {})
  const dir = mkdtempSync(path.join(tmpdir(), 'piclock-settings-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = path.join(dir, 'settings.json')
  return { dir, file, boot: () => createSettings(dir), written: () => JSON.parse(readFileSync(file, 'utf8')) }
}

test('no file: the defaults', t => {
  assert.deepEqual(setup(t).boot().get(), DEFAULT_SETTINGS)
})

test('a change is kept over a restart, and only what changed is written', t => {
  const { boot, written } = setup(t)
  assert.deepEqual(boot().update({ snoozeMinutes: 5 }), { version: 1, settings: { ...DEFAULT_SETTINGS, snoozeMinutes: 5 } })
  assert.deepEqual(boot().get(), { ...DEFAULT_SETTINGS, snoozeMinutes: 5 })
  assert.deepEqual(written(), { snoozeMinutes: 5 })
})

test('a second change keeps the first', t => {
  const { boot, written } = setup(t)
  boot().update({ snoozeMinutes: 5 })
  boot().update({ alarmVolume: 60 })
  assert.deepEqual(written(), { snoozeMinutes: 5, alarmVolume: 60 })
})

test('a file from the old clock: what is gone is ignored, the rest is kept, and the next change tidies it', t => {
  const { boot, file, written } = setup(t)
  const kept = { snoozeMinutes: 5, alarmVolume: 70, alarmVoice: false }
  writeFileSync(file, JSON.stringify({ accentColor: '#e87272', clockFace: 'modak', colonPulse: false, nightFrom: 22, nightTo: 6, ...kept }))
  const settings = boot()
  assert.deepEqual(settings.get(), { ...DEFAULT_SETTINGS, ...kept })
  settings.update({ snoozeMinutes: 6 })
  assert.deepEqual(written(), { ...kept, snoozeMinutes: 6 })
})

test('a damaged file: the defaults, and it can be saved over', t => {
  const { boot, file, written } = setup(t)
  writeFileSync(file, '{"snooze')
  const settings = boot()
  assert.deepEqual(settings.get(), DEFAULT_SETTINGS)
  settings.update({ alarmVolume: 60 })
  assert.deepEqual(written(), { alarmVolume: 60 })
})

test('a change that cannot be written throws, and is not kept', t => {
  const { boot, dir } = setup(t)
  const settings = boot()
  rmSync(dir, { recursive: true })
  assert.throws(() => settings.update({ snoozeMinutes: 5 }))
  assert.equal(settings.get().snoozeMinutes, DEFAULT_SETTINGS.snoozeMinutes)
})

test('each change has a higher version; one that fails does not', t => {
  const { boot, dir } = setup(t)
  const settings = boot()
  assert.equal(settings.saved().version, 0)
  settings.update({ snoozeMinutes: 5 }); settings.update({ snoozeMinutes: 6 })
  rmSync(dir, { recursive: true })
  assert.throws(() => settings.update({ snoozeMinutes: 7 }))
  assert.deepEqual(settings.saved(), { version: 2, settings: { ...DEFAULT_SETTINGS, snoozeMinutes: 6 } })
})

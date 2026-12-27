import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createAlarmClock, parseAlarmInput } from './alarms.ts'

// 2027-01-01 is a Friday.
const at = (h: number, m: number, s = 0, day = 1) => new Date(2027, 0, day, h, m, s)
const weekday = { time: '07:30', days: [1, 2, 3, 4, 5], enabled: true }

/** boot() is a server start; calling it again on the same folder is a restart. */
function setup(t: { after: (fn: () => void) => void }) {
  const dir = mkdtempSync(path.join(tmpdir(), 'piclock-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const log: string[] = []
  let time = at(0, 0)
  let quiets = 0
  const boot = (when: Date) => {
    time = when
    const clock = createAlarmClock({
      dir,
      startSound: v => { log.push(`ring ${v}`); return v ?? '40%' },
      stopSound: v => { log.push(`quiet ${v}`) },
      onRing: () => {}, onQuiet: () => { quiets++ },
      now: () => time,
    })
    clock.start()
    return { ...clock, tickAt: (d: Date) => { time = d; clock.tick() } }
  }
  return { dir, log, quiets: () => quiets, boot }
}

test('rings once at its time, and again the next day', t => {
  const { log, boot } = setup(t)
  const clock = boot(at(0, 0, 0, 4))
  clock.add(weekday)
  clock.tickAt(at(7, 29, 59, 4)); assert.deepEqual(log, [])
  clock.tickAt(at(7, 30, 9, 4)); assert.equal(clock.ringing()?.time, '07:30')
  clock.dismiss()
  clock.tickAt(at(7, 30, 19, 4)); clock.tickAt(at(8, 0, 0, 4))
  assert.deepEqual(log, ['ring null', 'quiet 40%'])
  clock.tickAt(at(7, 30, 0, 5)); assert.equal(log.length, 3)
})

test('missed while the server was down: rings late, but not after an hour', t => {
  const { log, boot } = setup(t)
  boot(at(0, 0)).add(weekday)
  boot(at(8, 45)).tick(); assert.deepEqual(log, [])
  boot(at(8, 10)).tick(); assert.deepEqual(log, ['ring null'])
})

test('an alarm set for a time just gone waits for its next day', t => {
  const { log, boot } = setup(t)
  const clock = boot(at(7, 40))
  const { id } = clock.add({ ...weekday, enabled: false })
  clock.update(id, { enabled: true })
  clock.tick()
  assert.deepEqual(log, [])
})

test('alarms stored before armedAt existed do not ring again after an upgrade', t => {
  const { dir, log, boot } = setup(t)
  writeFileSync(path.join(dir, 'alarms.json'), JSON.stringify([{ id: 'old', ...weekday }]))
  const clock = boot(at(7, 50)); clock.tick()
  assert.deepEqual(log, [])
  clock.tickAt(at(7, 30, 0, 4)); assert.equal(log.length, 1)
})

test('a snooze survives a restart, and rings late if it was missed', t => {
  const { log, boot } = setup(t)
  const clock = boot(at(0, 0)); clock.add(weekday)
  assert.equal(clock.snoozedUntil(), null)
  clock.tickAt(at(7, 30)); clock.snooze(9)
  assert.deepEqual(clock.snoozedUntil(), at(7, 39))
  const after = boot(at(7, 35))
  assert.equal(after.ringing(), null)
  after.tickAt(at(7, 38)); assert.equal(log.length, 2)
  after.tickAt(at(7, 45)); assert.equal(after.ringing()?.time, '07:30')
  after.dismiss()
  after.tickAt(at(7, 55)); assert.equal(log.length, 4)
})

test('a restart while ringing rings on, and still restores the original volume', t => {
  const { log, boot } = setup(t)
  const clock = boot(at(0, 0)); clock.add(weekday); clock.tickAt(at(7, 30))
  boot(at(7, 31)).dismiss()
  assert.deepEqual(log, ['ring null', 'ring 40%', 'quiet 40%'])
  boot(at(7, 32)); assert.equal(log.length, 3)
})

test('gives up after five minutes unanswered, and rings again the next day', t => {
  const { log, boot } = setup(t)
  const clock = boot(at(0, 0, 0, 4)); clock.add(weekday)
  clock.tickAt(at(7, 30, 0, 4))
  clock.tickAt(at(7, 34, 59, 4)); assert.equal(clock.ringing()?.time, '07:30')
  clock.tickAt(at(7, 35, 0, 4)); assert.equal(clock.ringing(), null)
  clock.tickAt(at(7, 35, 10, 4))
  assert.deepEqual(log, ['ring null', 'quiet 40%'])
  clock.tickAt(at(7, 30, 0, 5)); assert.equal(log.length, 3)
})

test('giving up tells the page, and leaves another alarm\'s snooze alone', t => {
  const { log, quiets, boot } = setup(t)
  const clock = boot(at(0, 0)); clock.add(weekday); clock.add({ ...weekday, time: '07:32' })
  clock.tickAt(at(7, 30)); clock.snooze(9)
  clock.tickAt(at(7, 32)); clock.tickAt(at(7, 37))
  assert.equal(quiets(), 2)
  assert.deepEqual(clock.snoozedUntil(), at(7, 39))
  clock.tickAt(at(7, 39)); assert.equal(clock.ringing()?.time, '07:30')
  assert.equal(log.length, 5)
})

test('ringing when the server died hours ago: silent, volume restored', t => {
  const { log, boot } = setup(t)
  const clock = boot(at(0, 0)); clock.add(weekday); clock.tickAt(at(7, 30))
  assert.equal(boot(at(12, 0)).ringing(), null)
  assert.deepEqual(log, ['ring null', 'quiet 40%'])
})

test('a one-off turns itself off', t => {
  const { boot } = setup(t)
  const clock = boot(at(0, 0)); clock.add({ ...weekday, days: [] }); clock.tickAt(at(7, 30))
  assert.equal(clock.list()[0].enabled, false)
})

test('an unreadable alarms.json: the last good list still rings', t => {
  const { dir, log, boot } = setup(t)
  const clock = boot(at(0, 0)); clock.add(weekday)
  writeFileSync(path.join(dir, 'alarms.json'), '[{"id":')
  clock.tickAt(at(7, 30)); assert.equal(log.length, 1)
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'alarms.json'), 'utf8')).length, 1)
})

test('a disk that refuses writes: still rings, once, and a new alarm reports failure', t => {
  const { dir, log, boot } = setup(t)
  const clock = boot(at(0, 0)); clock.add(weekday)
  // A folder where the temporary file goes makes every write fail, even as root.
  mkdirSync(path.join(dir, 'alarms.json.tmp')); mkdirSync(path.join(dir, 'alarm-state.json.tmp'))
  clock.tickAt(at(7, 30)); clock.dismiss(); clock.tickAt(at(7, 31))
  assert.deepEqual(log, ['ring null', 'quiet 40%'])
  assert.throws(() => clock.add(weekday))
})

test('parseAlarmInput: keeps only checked fields', () => {
  assert.deepEqual(parseAlarmInput({ time: '07:30', days: [1], enabled: true, id: 'x', armedAt: 1 }), { time: '07:30', days: [1], enabled: true })
  for (const bad of [null, { time: '99:99' }, { days: [7] }, { days: 'Mon' }, { enabled: 'yes' }]) {
    assert.equal(parseAlarmInput(bad), null)
  }
})

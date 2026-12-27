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
  const snoozes: (number | null)[] = []
  const boot = (when: Date) => {
    time = when
    const clock = createAlarmClock({
      dir,
      startSound: v => { log.push(`ring ${v}`); return v ?? '40%' },
      stopSound: v => { log.push(`quiet ${v}`) },
      onRing: () => {}, onQuiet: () => { quiets++ },
      onSnooze: snooze => { snoozes.push(snooze && snooze.until) },
      now: () => time,
    })
    clock.start()
    return { ...clock, tickAt: (d: Date) => { time = d; clock.tick() } }
  }
  return { dir, log, quiets: () => quiets, snoozes, boot }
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
  assert.equal(clock.snoozed(), null)
  clock.tickAt(at(7, 30)); clock.snooze(9)
  assert.equal(clock.snoozed()?.until, at(7, 39).getTime())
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
  assert.equal(clock.snoozed()?.until, at(7, 39).getTime())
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
  assert.throws(() => clock.add({ ...weekday, time: '06:00' }))
})

test('a snoozed alarm turned off or deleted stays silent, and the page is told', t => {
  for (const end of ['off', 'deleted', 'one-off, off already'] as const) {
    const { log, quiets, snoozes, boot } = setup(t)
    const clock = boot(at(0, 0))
    const { id } = clock.add({ ...weekday, days: end === 'one-off, off already' ? [] : weekday.days })
    clock.tickAt(at(7, 30)); clock.snooze(9)
    if (end === 'deleted') clock.remove(id)
    else clock.update(id, { enabled: false })
    assert.equal(clock.snoozed(), null, end)
    assert.deepEqual(snoozes, [at(7, 39).getTime(), null], end)
    assert.equal(quiets(), 1, end)  // the snooze's own
    boot(at(7, 38)).tickAt(at(7, 39))
    assert.deepEqual(log, ['ring null', 'quiet 40%'], end)
  }
})

test('a snooze stands when its alarm is edited, turned on, or not saved as off, and when another goes', t => {
  const { dir, snoozes, boot } = setup(t)
  const clock = boot(at(0, 0))
  const { id } = clock.add({ ...weekday, days: [] }), other = clock.add({ ...weekday, time: '09:00' })
  clock.tickAt(at(7, 30)); clock.snooze(9)
  clock.update(id, { time: '08:00', days: [1], enabled: true })
  clock.update(id, { enabled: true })
  clock.update(other.id, { enabled: false }); clock.remove(other.id)
  mkdirSync(path.join(dir, 'alarms.json.tmp'))
  assert.throws(() => clock.update(id, { enabled: false }))
  assert.throws(() => clock.remove(id))
  assert.deepEqual(snoozes, [at(7, 39).getTime()])
  clock.tickAt(at(7, 39)); assert.equal(clock.ringing()?.id, id)
})

test('ending one alarm\'s snooze leaves another that is ringing', t => {
  const { log, quiets, boot } = setup(t)
  const clock = boot(at(0, 0)), { id } = clock.add(weekday); clock.add({ ...weekday, time: '07:32' })
  clock.tickAt(at(7, 30)); clock.snooze(9)
  clock.tickAt(at(7, 32)); clock.update(id, { enabled: false })
  assert.equal(clock.snoozed(), null)
  assert.equal(clock.ringing()?.time, '07:32')
  assert.equal(quiets(), 1)
  assert.deepEqual(log, ['ring null', 'quiet 40%', 'ring null'])
})

test('Snooze pressed twice is still that alarm\'s', t => {
  const { boot } = setup(t)
  const clock = boot(at(0, 0)), { id } = clock.add(weekday)
  clock.tickAt(at(7, 30)); clock.snooze(9); clock.snooze(9)
  assert.equal(clock.snoozed()?.alarm.id, id)
})

test('the page is told of a snooze only as it changes, and hears it is over once the sound has begun', t => {
  const { snoozes, log, boot } = setup(t)
  const clock = boot(at(0, 0)); clock.add(weekday)
  clock.tickAt(at(7, 30)); clock.dismiss()
  assert.deepEqual(snoozes, [])
  clock.tickAt(at(7, 30, 0, 4)); clock.snooze(9)
  snoozes.push = () => { log.push('told'); return 0 }
  clock.tickAt(at(7, 39, 0, 4))
  assert.deepEqual(log.slice(-2), ['ring null', 'told'])
})

test('the same alarm saved twice, as after an answer that was lost, is one alarm', t => {
  const { boot } = setup(t)
  const clock = boot(at(0, 0))
  const { id } = clock.add(weekday)
  assert.equal(clock.add({ ...weekday }).id, id)
  assert.equal(clock.list().length, 1)
  clock.add({ ...weekday, days: [6] }); clock.add({ ...weekday, time: '07:31' })
  assert.equal(clock.list().length, 3)
  clock.update(id, { enabled: false })
  assert.notEqual(clock.add(weekday).id, id)  // one that is off is no reason not to ring
})

test('parseAlarmInput: keeps only checked fields', () => {
  assert.deepEqual(parseAlarmInput({ time: '07:30', days: [1], enabled: true, id: 'x', armedAt: 1 }), { time: '07:30', days: [1], enabled: true })
  for (const bad of [null, { time: '99:99' }, { days: [7] }, { days: 'Mon' }, { enabled: 'yes' }]) {
    assert.equal(parseAlarmInput(bad), null)
  }
})

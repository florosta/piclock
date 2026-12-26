import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { ALARM_VOLUME, BACKSTOP_AFTER_MS } from '../../src/config/alarmSound.ts'
import { createAlarmSound, parseVolume, type AlarmSoundDeps } from './sound.ts'

const morning = new Date(2027, 0, 4, 7, 30)
const before = (minutes: number) => new Date(morning.getTime() - minutes * 60_000)

function setup(t: TestContext, over: Partial<AlarmSoundDeps> = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'error', () => {})
  t.mock.method(console, 'log', () => {})
  const [cache, sounds] = ['cache', 'sounds'].map(n => mkdtempSync(path.join(tmpdir(), `piclock-${n}-`)))
  t.after(() => [cache, sounds].forEach(d => rmSync(d, { recursive: true, force: true })))
  const add = (folder: string, ...names: string[]) => names.forEach(n => writeFileSync(path.join(folder, n), ''))
  add(sounds, 'morning-start.mp3', 'morning-loop.mp3', 'backstop.mp3')

  type Player = EventEmitter & { file: string; killed: boolean; kill: () => void }
  const players: Player[] = []
  const volumes: number[] = []
  const composed: string[] = []
  const sound = createAlarmSound({
    cache, sounds,
    setVolume: v => volumes.push(v),
    readDay: async () => ({ date: '2027-01-04' }),
    compose: async (folder, day) => { composed.push(day.date); add(folder, `${day.date}-start.wav`, `${day.date}-loop.wav`) },
    play: args => {
      const proc = Object.assign(new EventEmitter(), {
        file: path.basename(args.find(a => /\.(wav|mp3)$/.test(a))!), killed: false,
      }) as Player
      proc.kill = () => { proc.killed = true; proc.emit('close') }
      players.push(proc)
      return proc as unknown as ChildProcess
    },
    now: () => morning,
    ...over,
  })
  return { sound, players, volumes, composed, cache, sounds, add, wait: (ms: number) => t.mock.timers.tick(ms), files: () => players.map(p => p.file) }
}

test('plays the day\'s piece below full volume, then the backstop at full', t => {
  const { sound, add, cache, files, volumes, players, wait } = setup(t)
  add(cache, '2027-01-04-start.wav', '2027-01-04-loop.wav')
  sound.ring()
  wait(BACKSTOP_AFTER_MS - 1); assert.deepEqual(files(), ['2027-01-04-start.wav'])
  wait(1); assert.deepEqual(files(), ['2027-01-04-start.wav', 'backstop.mp3'])
  assert.ok(players[0].killed)
  assert.deepEqual(volumes, [ALARM_VOLUME, 100])
})

test('nothing composed, or only half of it: the bundled piece', t => {
  const { sound, add, cache, files } = setup(t)
  add(cache, '2027-01-04-start.wav', '2027-01-03-loop.wav')
  sound.ring()
  assert.deepEqual(files(), ['morning-start.mp3'])
})

test('a player that dies moves on, and the backstop never gives up', t => {
  const { sound, players, files, wait } = setup(t)
  sound.ring()
  for (let i = 0; i < 3; i++) { players[i].emit('error', new Error('no')); players[i].emit('close'); wait(2000) }
  assert.deepEqual(files(), ['morning-start.mp3', 'backstop.mp3', 'backstop.mp3', 'backstop.mp3'])
})

test('stop means silence: nothing retries or escalates', t => {
  const { sound, players, wait } = setup(t)
  sound.ring(); sound.stop()
  wait(BACKSTOP_AFTER_MS * 2)
  assert.equal(players.length, 1); assert.ok(players[0].killed)
  sound.ring(); players[1].emit('close'); sound.stop(); wait(BACKSTOP_AFTER_MS * 2)
  assert.equal(players.length, 2)
})

test('ringing again replaces the sound rather than doubling it', t => {
  const { sound, players } = setup(t)
  sound.ring(); sound.ring()
  assert.deepEqual(players.map(p => p.killed), [true, false])
})

test('ALARM_SOUND plays instead, and composes nothing; missing, it is ignored', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'piclock-own-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const own = path.join(dir, 'own.mp3')
  const { sound, files, composed } = setup(t, { override: own })
  sound.ring(); assert.deepEqual(files(), ['morning-start.mp3'])
  writeFileSync(own, '')
  await sound.prepare(morning); sound.ring()
  assert.deepEqual(composed, []); assert.equal(files()[1], 'own.mp3')
})

test('prepare: only when the alarm is close, once, and clears out other days', async t => {
  let now = before(60)
  const { sound, composed, cache, add } = setup(t, { now: () => now })
  add(cache, '2027-01-03-loop.wav')
  await sound.prepare(null); await sound.prepare(morning); assert.deepEqual(composed, [])
  now = before(9)
  await Promise.all([sound.prepare(morning), sound.prepare(morning)]); await sound.prepare(morning)
  assert.deepEqual(composed, ['2027-01-04'])
  assert.deepEqual(readdirSync(cache).sort(), ['2027-01-04-loop.wav', '2027-01-04-start.wav'])
})

test('prepare: a composer that fails is tried twice, and does not throw', async t => {
  let tries = 0
  const { sound, files } = setup(t, { compose: async () => { tries++; throw new Error('no') } })
  for (let i = 0; i < 4; i++) await sound.prepare(morning)
  assert.equal(tries, 2)
  sound.ring(); assert.deepEqual(files(), ['morning-start.mp3'])
})

test('parseVolume: a percent, or the default', () => {
  assert.equal(parseVolume('60'), 60)
  for (const bad of [undefined, '', ' ', 'loud', '0', '-5', '250']) assert.equal(parseVolume(bad), ALARM_VOLUME)
})

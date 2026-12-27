import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createAlarmSound, type AlarmSoundDeps } from './sound.ts'
import { RATE, wav } from './synth.ts'

const HOUR = 3_600_000
const morning = new Date(2027, 0, 4, 7, 30)
const before = (minutes: number) => new Date(morning.getTime() - minutes * 60_000)

function setup(t: TestContext, over: Partial<AlarmSoundDeps> = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'error', () => {})
  t.mock.method(console, 'log', () => {})
  const [cache, sounds] = ['cache', 'sounds'].map(n => mkdtempSync(path.join(tmpdir(), `piclock-${n}-`)))
  t.after(() => [cache, sounds].forEach(d => rmSync(d, { recursive: true, force: true })))
  const add = (folder: string, ...names: string[]) => names.forEach(n => writeFileSync(path.join(folder, n), ''))
  add(sounds, 'morning-start.mp3', 'morning-loop.mp3')

  type Player = EventEmitter & { file: string; killed: boolean; kill: () => void }
  const players: Player[] = []
  const volumes: number[] = []
  const composed: string[] = []
  const sound = createAlarmSound({
    cache, sounds,
    volume: () => 85,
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

test('plays the day\'s piece at the alarm\'s volume, and only that, until answered', t => {
  const { sound, add, cache, files, volumes, players, wait } = setup(t)
  add(cache, '2027-01-04-start.wav', '2027-01-04-loop.wav')
  sound.ring()
  wait(HOUR)
  assert.deepEqual(files(), ['2027-01-04-start.wav'])
  assert.ok(!players[0].killed)
  assert.deepEqual(volumes, [85])
})

test('nothing composed, or only half of it: the bundled piece', t => {
  const { sound, add, cache, files } = setup(t)
  add(cache, '2027-01-04-start.wav', '2027-01-03-loop.wav')
  sound.ring()
  assert.deepEqual(files(), ['morning-start.mp3'])
})

test('a player that dies moves on to the bundled piece, which never gives up', t => {
  const { sound, players, files, wait, add, cache } = setup(t)
  add(cache, '2027-01-04-start.wav', '2027-01-04-loop.wav')
  sound.ring()
  for (let i = 0; i < 3; i++) { players[i].emit('error', new Error('no')); players[i].emit('close'); wait(2000) }
  assert.deepEqual(files(), ['2027-01-04-start.wav', 'morning-start.mp3', 'morning-start.mp3', 'morning-start.mp3'])
})

test('stop means silence: nothing retries', t => {
  const { sound, players, wait } = setup(t)
  sound.ring(); sound.stop()
  wait(HOUR)
  assert.equal(players.length, 1); assert.ok(players[0].killed)
  sound.ring(); players[1].emit('close'); sound.stop(); wait(HOUR)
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

test('the volume is read as it rings, and holds until it stops', t => {
  let level = 60
  const { sound, players, volumes, wait } = setup(t, { volume: () => level })
  sound.ring(); level = 30
  players[0].emit('close'); wait(2000)
  assert.deepEqual(volumes, [60, 60])
  sound.ring(); assert.equal(volumes.at(-1), 30)
})

/** A sound with real files behind it, for the voice to be mixed into. */
function withVoice(t: TestContext, over: Partial<AlarmSoundDeps> = {}) {
  const clock = { now: before(5) }
  const said: [Date, boolean][] = []
  const s = setup(t, {
    now: () => clock.now,
    say: async (at, snoozed) => {
      said.push([at, snoozed])
      const clip = path.join(s.cache, 'voice.wav')
      writeFileSync(clip, wav([new Float64Array(RATE).fill(0.5), new Float64Array(RATE)]))
      return { clip }
    },
    ...over,
  })
  const quiet = new Float64Array(5 * RATE).fill(0.1)
  s.add(s.cache, '2027-01-04-start.wav', '2027-01-04-loop.wav')
  writeFileSync(path.join(s.cache, '2027-01-04-open.wav'), wav([quiet, quiet]))
  return { ...s, clock, said }
}

test('the voice: made once, and plays if the alarm rings on time', async t => {
  const { sound, clock, said, files, players, wait } = withVoice(t)
  await sound.prepare(morning); await sound.prepare(morning)
  assert.deepEqual(said, [[morning, false]])
  clock.now = new Date(morning.getTime() + 9000)
  sound.ring(); assert.deepEqual(files(), ['2027-01-04-voiced.wav'])
  players[0].emit('close'); wait(2000)
  assert.equal(files()[1], '2027-01-04-start.wav')
})

test('the voice: not when it rings late or early, or after a restart', async t => {
  const { sound, clock, files, cache, sounds } = withVoice(t)
  await sound.prepare(morning)
  clock.now = before(-20); sound.ring()
  clock.now = before(3); sound.ring()
  clock.now = morning
  createAlarmSound({ cache, sounds, volume: () => 85, setVolume: () => {}, readDay: async () => ({ date: '' }), now: () => morning,
    play: args => { assert.ok(!args.some(a => a.includes('voiced'))); return new EventEmitter() as ChildProcess } }).ring()
  assert.deepEqual(files(), ['2027-01-04-start.wav', '2027-01-04-start.wav'])
})

test('the voice: a snooze gets a new one', async t => {
  const { sound, clock, said, files } = withVoice(t)
  await sound.prepare(morning)
  clock.now = morning; sound.ring(); sound.stop()
  const later = before(-9)
  await sound.prepare(later, true)
  assert.deepEqual(said, [[morning, false], [later, true]])
  clock.now = later; sound.ring()
  assert.equal(files()[1], '2027-01-04-voiced.wav')
})

test('the voice: a failure is tried twice, and the music plays without it', async t => {
  for (const say of [async () => null, async () => { throw new Error('no') }, async () => ({ clip: '/nowhere.wav' })]) {
    await t.test('', async t => {
      let tries = 0
      const { sound, clock, files } = withVoice(t, { say: async () => { tries++; return say() } })
      for (let i = 0; i < 4; i++) await sound.prepare(morning)
      assert.equal(tries, 2)
      clock.now = morning; sound.ring(); assert.deepEqual(files(), ['2027-01-04-start.wav'])
    })
  }
})

test('the voice: off, no clip is made; back on, one is', async t => {
  let voice = false
  const { sound, said } = withVoice(t, { voice: () => voice })
  for (let i = 0; i < 3; i++) await sound.prepare(morning)
  assert.deepEqual(said, [])
  voice = true; await sound.prepare(morning)
  assert.deepEqual(said, [[morning, false]])
})

test('the voice: turned off after her clip was made, the music plays alone', async t => {
  let voice = true
  const { sound, clock, files } = withVoice(t, { voice: () => voice })
  await sound.prepare(morning); voice = false
  clock.now = morning; sound.ring()
  assert.deepEqual(files(), ['2027-01-04-start.wav'])
})

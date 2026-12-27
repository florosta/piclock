import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_SETTINGS, SAVE_DELAY_MS } from '../config/settings.ts'
import type { Settings } from '../config/settings.ts'
import { createSettingsSync } from './settingsSync.ts'

const settled = () => new Promise(resolve => setImmediate(resolve))

/** A server the test answers for: save() accepts the oldest send, refuse() does not. */
function setup(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'error', () => {})
  let server = DEFAULT_SETTINGS
  const shown: Settings[] = []
  const sent: Partial<Settings>[] = []
  const waiting: { save: () => void; refuse: () => void }[] = []
  const sync = createSettingsSync({
    initial: DEFAULT_SETTINGS,
    send: change => new Promise((resolve, reject) => {
      sent.push(change)
      waiting.push({
        save: () => { server = { ...server, ...change }; resolve(server) },
        refuse: () => reject(new Error('no')),
      })
    }),
    onChange: s => shown.push(s),
  })
  return {
    sync, shown, sent,
    now: () => shown.at(-1)!,
    save: async () => { waiting.shift()!.save(); await settled() },
    refuse: async () => { waiting.shift()!.refuse(); await settled() },
    wait: async (ms: number) => { t.mock.timers.tick(ms); await settled() },
  }
}

test('a drag shows every step and is sent once', async t => {
  const { sync, shown, sent, now, save, wait } = setup(t)
  for (const dayBrightness of [10, 11, 12]) { sync.change({ dayBrightness }); await wait(SAVE_DELAY_MS - 1) }
  assert.deepEqual(shown.map(s => s.dayBrightness), [10, 11, 12])
  assert.deepEqual(sent, [])
  await wait(1)
  assert.deepEqual(sent, [{ dayBrightness: 12 }])
  await save()
  assert.equal(now().dayBrightness, 12)
})

test('settings from the server do not move what is being changed', async t => {
  const { sync, now, save, wait } = setup(t)
  const elsewhere = { ...DEFAULT_SETTINGS, snoozeMinutes: 5 }
  const both = { ...elsewhere, dayBrightness: 12 }
  sync.change({ dayBrightness: 12 })
  sync.receive(elsewhere); assert.deepEqual(now(), both)
  await wait(SAVE_DELAY_MS)
  sync.receive(elsewhere); assert.deepEqual(now(), both)
  await save()
  sync.receive(both); assert.deepEqual(now(), both)
})

test('a change that is not saved goes back', async t => {
  const { sync, now, refuse, wait } = setup(t)
  sync.change({ alarmVolume: 60 }); await wait(SAVE_DELAY_MS)
  await refuse()
  assert.deepEqual(now(), DEFAULT_SETTINGS)
})

test('a failed send does not lose a newer change, which is still sent', async t => {
  const { sync, sent, now, refuse, wait } = setup(t)
  sync.change({ alarmVolume: 60 }); await wait(SAVE_DELAY_MS)
  sync.change({ snoozeMinutes: 5 })
  await refuse()
  assert.deepEqual(now(), { ...DEFAULT_SETTINGS, snoozeMinutes: 5 })
  await wait(SAVE_DELAY_MS)
  assert.deepEqual(sent, [{ alarmVolume: 60 }, { snoozeMinutes: 5 }])
})

test('flush sends at once, after one already under way, and never rejects', async t => {
  const { sync, sent, save, refuse, wait } = setup(t)
  await sync.flush(); assert.deepEqual(sent, [])
  sync.change({ alarmVolume: 60 }); await wait(SAVE_DELAY_MS)
  sync.change({ snoozeMinutes: 5 })
  let flushed = false
  const flushing = sync.flush().then(() => { flushed = true })
  await settled(); assert.deepEqual(sent, [{ alarmVolume: 60 }])
  await save()
  assert.deepEqual(sent, [{ alarmVolume: 60 }, { snoozeMinutes: 5 }]); assert.ok(!flushed)
  await refuse(); await flushing
  await wait(SAVE_DELAY_MS)
  assert.equal(sent.length, 2)
})

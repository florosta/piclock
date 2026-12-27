import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_SETTINGS, SAVE_DELAY_MS } from '../config/settings.ts'
import type { SavedSettings, Settings } from '../config/settings.ts'
import { createSettingsSync } from './settingsSync.ts'

const settled = () => new Promise(resolve => setImmediate(resolve))

/** A server the test answers for: save() accepts the oldest send, refuse() does not. */
function setup(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'error', () => {})
  let server: SavedSettings = { version: 0, settings: DEFAULT_SETTINGS }
  const shown: Settings[] = []
  const sent: Partial<Settings>[] = []
  const waiting: { save: () => void; refuse: () => void }[] = []
  const sync = createSettingsSync({
    initial: DEFAULT_SETTINGS,
    send: change => new Promise((resolve, reject) => {
      sent.push(change)
      waiting.push({
        save: () => { server = { version: server.version + 1, settings: { ...server.settings, ...change } }; resolve(server) },
        refuse: () => reject(new Error('no')),
      })
    }),
    onChange: s => shown.push(s),
  })
  /** Another page makes a change, which only the server knows of until hear(). */
  const elsewhere = (change: Partial<Settings>) => {
    server = { version: server.version + 1, settings: { ...server.settings, ...change } }
  }
  return {
    elsewhere, hear: () => sync.receive(server),
    sync, shown, sent,
    now: () => shown.at(-1)!,
    save: async () => { waiting.shift()!.save(); await settled() },
    refuse: async () => { waiting.shift()!.refuse(); await settled() },
    wait: async (ms: number) => { t.mock.timers.tick(ms); await settled() },
  }
}

test('a tap is sent at once, as a page that is closing may not get to', async t => {
  const { sync, sent, save, wait } = setup(t)
  sync.change({ snoozeMinutes: 5 }); await settled()
  assert.deepEqual(sent, [{ snoozeMinutes: 5 }])
  await save(); await wait(SAVE_DELAY_MS)
  assert.equal(sent.length, 1)
  sync.change({ snoozeMinutes: 6 }); await settled()
  assert.deepEqual(sent.at(-1), { snoozeMinutes: 6 })
})

test('a drag shows every step, and sends only the first and the last', async t => {
  const { sync, shown, sent, now, save, wait } = setup(t)
  for (const dayBrightness of [10, 11, 12]) { sync.change({ dayBrightness }); await wait(SAVE_DELAY_MS - 1) }
  assert.deepEqual(shown.map(s => s.dayBrightness), [10, 11, 12])
  assert.deepEqual(sent, [{ dayBrightness: 10 }])
  await save()
  assert.equal(now().dayBrightness, 12)
  await wait(1)
  assert.deepEqual(sent, [{ dayBrightness: 10 }, { dayBrightness: 12 }])
  await save()
  assert.equal(now().dayBrightness, 12)
})

test('settings from the server do not move what is being changed', async t => {
  const { sync, elsewhere, hear, now, save, wait } = setup(t)
  const both = { ...DEFAULT_SETTINGS, snoozeMinutes: 5, dayBrightness: 12 }
  sync.change({ dayBrightness: 12 })
  elsewhere({ snoozeMinutes: 5 })
  hear(); assert.deepEqual(now(), both)
  await wait(SAVE_DELAY_MS)
  hear(); assert.deepEqual(now(), both)
  await save()
  hear(); assert.deepEqual(now(), both)
})

test('a slow answer does not undo a newer change made elsewhere', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const shown: Settings[] = []
  let answer: (saved: SavedSettings) => void
  const sync = createSettingsSync({
    initial: DEFAULT_SETTINGS, onChange: s => shown.push(s), send: () => new Promise(resolve => { answer = resolve }),
  })
  sync.change({ snoozeMinutes: 5 }); t.mock.timers.tick(SAVE_DELAY_MS); await settled()
  const mine = { ...DEFAULT_SETTINGS, snoozeMinutes: 5 }
  const newest = { ...mine, alarmVolume: 60 }
  sync.receive({ version: 2, settings: newest })
  answer!({ version: 1, settings: mine }); await settled()
  assert.deepEqual(shown.at(-1), newest)
})

test('after a restart the server counts from the start again, and is still believed', async t => {
  const { sync, now } = setup(t)
  sync.receive({ version: 7, settings: DEFAULT_SETTINGS })
  sync.receive({ version: 0, settings: { ...DEFAULT_SETTINGS, snoozeMinutes: 5 } })
  assert.equal(now().snoozeMinutes, 5)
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

// During a deploy the old server still serves the new page.
test('from an older server, what is not allowed or not there is the default, and the version counts', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const shown: Settings[] = []
  let answer: (saved: SavedSettings) => void
  const sync = createSettingsSync({
    initial: DEFAULT_SETTINGS, onChange: s => shown.push(s), send: () => new Promise(resolve => { answer = resolve }),
  })
  const older = (version: number, snoozeMinutes: number) => {
    const { alarmVoice: _, ...settings } = { ...DEFAULT_SETTINGS, snoozeMinutes, nightFrom: 22, nightTo: 6 }
    return { version, settings } as unknown as SavedSettings
  }
  sync.receive(older(3, 5))
  assert.deepEqual(shown.at(-1), { ...DEFAULT_SETTINGS, snoozeMinutes: 5 })
  sync.change({ snoozeMinutes: 6 }); await settled()
  answer!(older(4, 6)); await settled()
  assert.deepEqual(shown.at(-1), { ...DEFAULT_SETTINGS, snoozeMinutes: 6 })
  sync.receive(older(9, 7))
  sync.change({ snoozeMinutes: 8 }); t.mock.timers.tick(SAVE_DELAY_MS); await settled()
  answer!(older(8, 8)); await settled()
  assert.equal(shown.at(-1)!.snoozeMinutes, 7)  // the answer is older than what was heard
})

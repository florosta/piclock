import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createListenTracker } from './listenTracker.ts'

type Call = { path: string; body: any }

const setup = (openResponse: { ok: boolean; json: () => Promise<any> } = {
  ok: true,
  json: async () => ({ sessionId: 's1' }),
}) => {
  const calls: Call[] = []
  let t = 0
  const post = async (path: string, body: unknown) => {
    calls.push({ path, body })
    return path === '/api/listen/open' ? openResponse : { ok: true, json: async () => ({}) }
  }
  const tracker = createListenTracker(post, () => t)
  return { calls, tracker, advance: (ms: number) => { t += ms } }
}

test('open then sync posts the session id and whole seconds listened', async () => {
  const { calls, tracker, advance } = setup()
  await tracker.open('item', 'ep')
  advance(30_000)
  await tracker.sync(120, 600)
  assert.deepEqual(calls[0], { path: '/api/listen/open', body: { itemId: 'item', episodeId: 'ep' } })
  assert.deepEqual(calls[1], {
    path: '/api/listen/sync',
    body: { sessionId: 's1', currentTime: 120, duration: 600, timeListened: 30 },
  })
})

test('close posts once; a second close posts nothing', async () => {
  const { calls, tracker, advance } = setup()
  await tracker.open('item', 'ep')
  advance(5_000)
  await tracker.close(10, 600)
  await tracker.close(10, 600)
  assert.equal(calls.filter(c => c.path === '/api/listen/close').length, 1)
})

test('sync before open posts nothing', async () => {
  const { calls, tracker } = setup()
  await tracker.sync(1, 2)
  assert.equal(calls.length, 0)
})

test('a rejecting post never makes a method reject', async () => {
  const tracker = createListenTracker(async () => { throw new Error('down') })
  await tracker.open('item', 'ep')
  await tracker.sync(1, 2)
  await tracker.close(1, 2)
})

test('a rejecting post after a good open still resolves', async () => {
  let first = true
  const tracker = createListenTracker(async () => {
    if (first) { first = false; return { ok: true, json: async () => ({ sessionId: 's' }) } }
    throw new Error('down')
  })
  await tracker.open('item', 'ep')
  await tracker.sync(1, 2)
  await tracker.close(1, 2)
})

test('open with ok: false leaves sync a no-op', async () => {
  const { calls, tracker } = setup({ ok: false, json: async () => ({}) })
  await tracker.open('item', 'ep')
  await tracker.sync(1, 2)
  assert.equal(calls.length, 1)
})

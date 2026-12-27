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

const deferred = () => {
  let resolve!: () => void
  const promise = new Promise<void>(r => { resolve = r })
  return { promise, resolve }
}

test('close reports the seconds listened since the last report', async () => {
  const { calls, tracker, advance } = setup()
  await tracker.open('item', 'ep')
  advance(12_000)
  await tracker.close(40, 600)
  assert.deepEqual(calls[1], {
    path: '/api/listen/close',
    body: { sessionId: 's1', currentTime: 40, duration: 600, timeListened: 12 },
  })
})

test('consecutive syncs each report only their own seconds', async () => {
  const { calls, tracker, advance } = setup()
  await tracker.open('item', 'ep')
  advance(10_000)
  await tracker.sync(10, 600)
  advance(5_000)
  await tracker.sync(15, 600)
  assert.deepEqual(calls.slice(1).map(c => c.body.timeListened), [10, 5])
})

test('a post that throws synchronously never makes a method reject', async () => {
  const tracker = createListenTracker(() => { throw new Error('sync throw') })
  await tracker.open('item', 'ep')
  await tracker.sync(1, 2)
  await tracker.close(1, 2)
})

test('a sync after close posts nothing', async () => {
  const { calls, tracker } = setup()
  await tracker.open('item', 'ep')
  await tracker.close(1, 2)
  await tracker.sync(1, 2)
  assert.deepEqual(calls.map(c => c.path), ['/api/listen/open', '/api/listen/close'])
})

test('an open answer without a sessionId leaves sync and close no-ops', async () => {
  const { calls, tracker } = setup({ ok: true, json: async () => ({}) })
  await tracker.open('item', 'ep')
  await tracker.sync(1, 2)
  await tracker.close(1, 2)
  assert.equal(calls.length, 1)
})

test('a failed sync keeps its seconds for the next report', async () => {
  let t = 0
  const calls: Call[] = []
  let failNext = false
  const tracker = createListenTracker(async (path, body) => {
    calls.push({ path, body })
    if (path === '/api/listen/open') return { ok: true, json: async () => ({ sessionId: 's1' }) }
    if (failNext) { failNext = false; return { ok: false, json: async () => ({}) } }
    return { ok: true, json: async () => ({}) }
  }, () => t)
  await tracker.open('item', 'ep')
  t += 10_000
  failNext = true
  await tracker.sync(10, 600)
  t += 5_000
  await tracker.sync(15, 600)
  assert.deepEqual(calls.slice(1).map(c => c.body.timeListened), [10, 15])
})

test('a throwing sync keeps its seconds for the next report', async () => {
  let t = 0
  const calls: Call[] = []
  let failNext = false
  const tracker = createListenTracker(async (path, body) => {
    calls.push({ path, body })
    if (path === '/api/listen/open') return { ok: true, json: async () => ({ sessionId: 's1' }) }
    if (failNext) { failNext = false; throw new Error('down') }
    return { ok: true, json: async () => ({}) }
  }, () => t)
  await tracker.open('item', 'ep')
  t += 10_000
  failNext = true
  await tracker.sync(10, 600)
  t += 5_000
  await tracker.close(15, 600)
  assert.deepEqual(calls.slice(1).map(c => c.body.timeListened), [10, 15])
})

test('a close called while open is in flight closes that session once it opens', async () => {
  const opening = deferred()
  const calls: Call[] = []
  const tracker = createListenTracker(async (path, body) => {
    calls.push({ path, body })
    if (path === '/api/listen/open') {
      await opening.promise
      return { ok: true, json: async () => ({ sessionId: 's1' }) }
    }
    return { ok: true, json: async () => ({}) }
  }, () => 0)
  const opened = tracker.open('item', 'ep')
  const closed = tracker.close(5, 600)
  opening.resolve()
  await Promise.all([opened, closed])
  assert.deepEqual(calls.map(c => [c.path, c.body.sessionId]), [
    ['/api/listen/open', undefined],
    ['/api/listen/close', 's1'],
  ])
})

test('an open called while a close is in flight waits for it', async () => {
  const closing = deferred()
  const calls: Call[] = []
  let opens = 0
  const tracker = createListenTracker(async (path, body) => {
    calls.push({ path, body })
    if (path === '/api/listen/open') {
      opens += 1
      return { ok: true, json: async () => ({ sessionId: `s${opens}` }) }
    }
    if (path === '/api/listen/close') await closing.promise
    return { ok: true, json: async () => ({}) }
  }, () => 0)
  await tracker.open('item', 'a')
  const closed = tracker.close(5, 600)
  const reopened = tracker.open('item', 'b')
  await new Promise(r => setTimeout(r, 0))
  assert.deepEqual(calls.map(c => c.path), ['/api/listen/open', '/api/listen/close'])
  closing.resolve()
  await Promise.all([closed, reopened])
  await tracker.sync(6, 600)
  assert.deepEqual(calls.map(c => [c.path, c.body.sessionId]), [
    ['/api/listen/open', undefined],
    ['/api/listen/close', 's1'],
    ['/api/listen/open', undefined],
    ['/api/listen/sync', 's2'],
  ])
})

test('a hung post is cut off by its timeout signal and does not block the next close', async () => {
  const signals: AbortController[] = []
  const calls: Call[] = []
  const tracker = createListenTracker(async (path, body, signal) => {
    calls.push({ path, body })
    if (path === '/api/listen/open') return { ok: true, json: async () => ({ sessionId: 's1' }) }
    if (path === '/api/listen/sync') {
      // like fetch: never settles until its signal aborts
      return new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('aborted')))
      })
    }
    return { ok: true, json: async () => ({}) }
  }, () => 0, () => {
    const controller = new AbortController()
    signals.push(controller)
    return controller.signal
  })
  await tracker.open('item', 'ep')
  const synced = tracker.sync(10, 600)
  const closed = tracker.close(20, 600)
  await new Promise(r => setTimeout(r, 0))
  assert.deepEqual(calls.map(c => c.path), ['/api/listen/open', '/api/listen/sync'])
  signals[1].abort() // the sync's timeout fires
  await Promise.all([synced, closed])
  assert.deepEqual(calls.map(c => c.path), ['/api/listen/open', '/api/listen/sync', '/api/listen/close'])
})

test('every post gets its own timeout signal', async () => {
  const seen: (AbortSignal | undefined)[] = []
  const tracker = createListenTracker(async (path, _body, signal) => {
    seen.push(signal)
    return path === '/api/listen/open'
      ? { ok: true, json: async () => ({ sessionId: 's1' }) }
      : { ok: true, json: async () => ({}) }
  })
  await tracker.open('item', 'ep')
  await tracker.sync(1, 2)
  await tracker.close(1, 2)
  assert.equal(seen.length, 3)
  assert.ok(seen.every(s => s instanceof AbortSignal))
  assert.equal(new Set(seen).size, 3)
})

test('a failed close still ends the session: a later sync posts nothing', async () => {
  const calls: Call[] = []
  const tracker = createListenTracker(async (path, body) => {
    calls.push({ path, body })
    if (path === '/api/listen/open') return { ok: true, json: async () => ({ sessionId: 's1' }) }
    return { ok: false, json: async () => ({}) }
  }, () => 0)
  await tracker.open('item', 'ep')
  await tracker.close(1, 2)
  await tracker.sync(1, 2)
  assert.deepEqual(calls.map(c => c.path), ['/api/listen/open', '/api/listen/close'])
})

test('a close with no place sends only the session id', async () => {
  const { calls, tracker, advance } = setup()
  await tracker.open('item', 'ep')
  advance(5_000)
  await tracker.close()
  assert.deepEqual(calls[1], { path: '/api/listen/close', body: { sessionId: 's1' } })
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Express } from 'express'
import {
  cleanupEpisode, finishEpisode, getJson, loadEpisodes, loadPodcasts, sessionUrl, runSweepPass, registerLibrary, seg, isSafeId,
  type Abs, type SweepDeps,
} from './library.ts'
import type { Episode } from '../src/types.ts'

const abs: Abs = {
  base: 'http://abs.test',
  headers: (extra = {}) => ({ Authorization: 'Bearer t', ...extra }),
}

const respond = (status: number) => async () => new Response('{}', { status })

test('cleanupEpisode: ok on 200', async () => {
  assert.deepEqual(await cleanupEpisode(abs, 'i', 'e', respond(200)), { ok: true })
})

test('cleanupEpisode: ok on 404, repeatedly (already gone)', async () => {
  assert.deepEqual(await cleanupEpisode(abs, 'i', 'e', respond(404)), { ok: true })
  assert.deepEqual(await cleanupEpisode(abs, 'i', 'e', respond(404)), { ok: true })
})

test('cleanupEpisode: not ok on 500', async () => {
  assert.deepEqual(await cleanupEpisode(abs, 'i', 'e', respond(500)), { ok: false })
})

test('cleanupEpisode: not ok and does not throw when fetch throws', async () => {
  const boom = async () => { throw new Error('down') }
  assert.deepEqual(await cleanupEpisode(abs, 'i', 'e', boom), { ok: false })
})

test('cleanupEpisode: hard-deletes the right URL', async () => {
  const calls: { url: string; method?: string }[] = []
  await cleanupEpisode(abs, 'item1', 'ep1', async (url, init) => {
    calls.push({ url: String(url), method: init?.method })
    return new Response('{}')
  })
  assert.deepEqual(calls, [{ url: 'http://abs.test/api/podcasts/item1/episode/ep1?hard=1', method: 'DELETE' }])
})

test('finishEpisode: PATCH before DELETE', async () => {
  const order: string[] = []
  const result = await finishEpisode(abs, 'i', 'e', 600, async (_url, init) => {
    order.push(init?.method ?? 'GET')
    return new Response('{}')
  })
  assert.deepEqual(order, ['PATCH', 'DELETE'])
  assert.deepEqual(result, { ok: true })
})

test('finishEpisode: PATCH body marks the episode finished', async () => {
  let body: unknown
  await finishEpisode(abs, 'i', 'e', 600, async (_url, init) => {
    if (init?.method === 'PATCH') body = JSON.parse(String(init.body))
    return new Response('{}')
  })
  assert.deepEqual(body, { currentTime: 600, duration: 600, progress: 1, isFinished: true })
})

test('finishEpisode: still attempts DELETE when PATCH throws', async () => {
  const order: string[] = []
  await finishEpisode(abs, 'i', 'e', 600, async (_url, init) => {
    order.push(init?.method ?? 'GET')
    if (init?.method === 'PATCH') throw new Error('down')
    return new Response('{}')
  })
  assert.deepEqual(order, ['PATCH', 'DELETE'])
})

test('cleanupEpisode: ids are percent-encoded into single segments', async () => {
  const urls: string[] = []
  await cleanupEpisode(abs, '../../items/X', 'e/../p', async url => {
    urls.push(String(url))
    return new Response('{}')
  })
  assert.equal(urls.length, 1)
  assert.ok(urls[0].includes('%2F'))
  assert.ok(!urls[0].includes('/../'))
  assert.equal(urls[0], 'http://abs.test/api/podcasts/..%2F..%2Fitems%2FX/episode/e%2F..%2Fp?hard=1')
})

test('finishEpisode: PATCH and DELETE urls encode ids', async () => {
  const urls: string[] = []
  await finishEpisode(abs, '../../items/X', 'e', 10, async url => {
    urls.push(String(url))
    return new Response('{}')
  })
  assert.equal(urls.length, 2)
  for (const u of urls) {
    assert.ok(u.includes('%2F'))
    assert.ok(!u.includes('/../'))
  }
})

test('sessionUrl: session id is one encoded segment', () => {
  const u = sessionUrl(abs, '../../items/X', 'sync')
  assert.equal(u, 'http://abs.test/api/session/..%2F..%2Fitems%2FX/sync')
  assert.ok(!u.includes('/../'))
})

const NOW = 10_000_000
const ep = (id: string, isFinished: boolean) => ({
  id, title: `T-${id}`, isFinished, podcast: { itemId: `item-${id}` },
}) as unknown as Episode

function makeDeps(over: Partial<SweepDeps> = {}) {
  const logs: string[] = []
  const cleaned: string[] = []
  const deps: SweepDeps = {
    loadEpisodes: async () => [ep('a', true), ep('b', false), ep('c', true)],
    cleanupEpisode: async (_i, e) => { cleaned.push(e); return { ok: true } },
    getLive: () => null,
    getLastSyncAt: () => 0,
    now: () => NOW,
    deleteEnabled: true,
    log: m => logs.push(m),
    ...over,
  }
  return { deps, logs, cleaned }
}

test('sweep: dry run deletes nothing and logs titles', async () => {
  const { deps, logs, cleaned } = makeDeps({ deleteEnabled: false })
  await runSweepPass(deps)
  assert.deepEqual(cleaned, [])
  assert.ok(logs.some(l => l.includes('T-a') && l.includes('T-c')))
})

test('sweep: delete mode cleans finished episodes only and logs titles', async () => {
  const { deps, logs, cleaned } = makeDeps()
  await runSweepPass(deps)
  assert.deepEqual(cleaned, ['a', 'c'])
  assert.ok(logs.some(l => l.includes('T-a')))
})

test('sweep: logs titles whose cleanup failed', async () => {
  const { deps, logs } = makeDeps({ cleanupEpisode: async (_i, e) => ({ ok: e !== 'c' }) })
  await runSweepPass(deps)
  assert.ok(logs.some(l => /fail/i.test(l) && l.includes('T-c') && !l.includes('T-a')))
})

test('sweep: skips the live episode', async () => {
  const { deps, cleaned } = makeDeps({ getLive: () => ({ episodeId: 'a', lastSync: NOW - 1000 }) })
  await runSweepPass(deps)
  assert.deepEqual(cleaned, ['c'])
})

test('sweep: does nothing when a sync was recent, proceeds when older', async () => {
  const recent = makeDeps({ getLastSyncAt: () => NOW - 89_000 })
  await runSweepPass(recent.deps)
  assert.deepEqual(recent.cleaned, [])
  assert.ok(recent.logs.some(l => l.includes('sweep skipped: playback active')))

  const old = makeDeps({ getLastSyncAt: () => NOW - 91_000 })
  await runSweepPass(old.deps)
  assert.deepEqual(old.cleaned, ['a', 'c'])
})

test('sweep: a sync arriving mid-pass stops further deletes', async () => {
  let calls = 0
  const { deps, cleaned } = makeDeps({ getLastSyncAt: () => (++calls >= 3 ? NOW : 0) })
  await runSweepPass(deps)
  assert.deepEqual(cleaned, ['a'])
})

// A stand-in for the Express app: records every registration so a test can
// call the handlers directly. registerLibrary's sweep is captured, not started.
type Handler = (req: unknown, res: unknown, next: () => void) => unknown
type Registration = { method: string; path: string; handler: Handler }

function stubLibrary() {
  const registrations: Registration[] = []
  const record = (method: string) => (path: string, handler: Handler) => { registrations.push({ method, path, handler }) }
  const app = { use: record('use'), get: record('get'), post: record('post'), delete: record('delete') }
  let sweepDeps: SweepDeps | undefined
  registerLibrary(app as unknown as Express, abs, deps => { sweepDeps = deps })
  const find = (method: string, path: string) => {
    const found = registrations.find(r => r.method === method && r.path === path)
    assert.ok(found, `${method} ${path} is registered`)
    return found.handler
  }
  return { find, sweep: () => { assert.ok(sweepDeps, 'sweep deps captured'); return sweepDeps } }
}

function stubRes() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) { res.statusCode = code; return res },
    json(body: unknown) { res.body = body; return res },
  }
  return res
}

// Replaces the global fetch for one test; ABS is never contacted.
async function withFetch(stub: typeof fetch, run: () => Promise<void>) {
  const real = globalThis.fetch
  globalThis.fetch = stub
  try { await run() } finally { globalThis.fetch = real }
}

test('wiring: a progress PATCH counts as playback for the sweep', () => {
  const { find, sweep } = stubLibrary()
  assert.equal(sweep().getLastSyncAt(), 0)
  let nexted = false
  const before = Date.now()
  find('use', '/api/abs-progress')({}, {}, () => { nexted = true })
  assert.ok(nexted, 'the request goes on to the progress route')
  assert.ok(sweep().getLastSyncAt() >= before)
  assert.ok(sweep().getLastSyncAt() <= Date.now())
})

test('close: forwards duration with position and time listened', async () => {
  const { find } = stubLibrary()
  const sent: { url: string; body: unknown }[] = []
  await withFetch(async (url, init) => {
    sent.push({ url: String(url), body: JSON.parse(String(init?.body)) })
    return new Response('{}')
  }, async () => {
    const res = stubRes()
    await find('post', '/api/listen/close')(
      { body: { sessionId: 's1', currentTime: 600, timeListened: 30, duration: 600 } }, res, () => {},
    )
    assert.equal(res.statusCode, 200)
  })
  assert.deepEqual(sent, [{
    url: 'http://abs.test/api/session/s1/close',
    body: { currentTime: 600, timeListened: 30, duration: 600 },
  }])
})

// ABS saves the place of a close that carries data, and none for an empty body.
test('close without a place sends ABS an empty body', async () => {
  const { find } = stubLibrary()
  const sent: { url: string; body: unknown }[] = []
  await withFetch(async (url, init) => {
    sent.push({ url: String(url), body: init?.body })
    return new Response('{}')
  }, async () => {
    const res = stubRes()
    await find('post', '/api/listen/close')({ body: { sessionId: 's1' } }, res, () => {})
    assert.equal(res.statusCode, 200)
  })
  assert.deepEqual(sent, [{ url: 'http://abs.test/api/session/s1/close', body: '{}' }])
})

test('seg: a hostile id becomes one segment', () => {
  assert.equal(seg('../../api/me/x'), '..%2F..%2Fapi%2Fme%2Fx')
  assert.equal(seg('a/b?c#d'), 'a%2Fb%3Fc%23d')
})

test('isSafeId: rejects ids that are exactly . or .., and non-strings', () => {
  assert.equal(isSafeId('.'), false)
  assert.equal(isSafeId('..'), false)
  assert.equal(isSafeId(undefined), false)
  assert.equal(isSafeId(42), false)
  assert.equal(isSafeId('ep1'), true)
  assert.equal(isSafeId('...'), true)
  assert.equal(isSafeId('../x'), true) // seg encodes the slash, so this stays one segment
})

test('routes: a . or .. id gets 400 and no ABS call', async () => {
  const { find } = stubLibrary()
  const calls: string[] = []
  const cases: [string, string, unknown][] = [
    ['post', '/api/listen/open', { body: { itemId: '..', episodeId: 'e' } }],
    ['post', '/api/listen/open', { body: { itemId: 'i', episodeId: '.' } }],
    ['post', '/api/listen/sync', { body: { sessionId: '..' } }],
    ['post', '/api/listen/close', { body: { sessionId: '.' } }],
    ['delete', '/api/episodes/:itemId/:episodeId', { params: { itemId: '..', episodeId: 'e' } }],
    ['delete', '/api/episodes/:itemId/:episodeId', { params: { itemId: 'i', episodeId: '..' } }],
    ['post', '/api/episodes/:itemId/:episodeId/finish', { params: { itemId: '.', episodeId: 'e' }, body: { duration: 10 } }],
    ['post', '/api/episodes/:itemId/:episodeId/finish', { params: { itemId: 'i', episodeId: '..' }, body: { duration: 10 } }],
  ]
  await withFetch(async url => { calls.push(String(url)); return new Response('{}') }, async () => {
    for (const [method, path, req] of cases) {
      const res = stubRes()
      await find(method, path)(req, res, () => {})
      assert.equal(res.statusCode, 400, `${method} ${path} ${JSON.stringify(req)}`)
    }
  })
  assert.deepEqual(calls, [])
})

// One podcast library, one show, one episode carrying fields the client never reads.
const absFixture = (url: string, sessionsStatus = 200): Response => {
  const path = new URL(url).pathname
  if (path === '/api/libraries') return Response.json({ libraries: [{ id: 'lib', mediaType: 'podcast' }] })
  if (path === '/api/me') {
    return Response.json({ mediaProgress: [{ episodeId: 'e1', currentTime: 30, isFinished: false, lastUpdate: 7 }] })
  }
  if (path === '/api/libraries/lib/items') return Response.json({ results: [{ id: 'item1' }] })
  if (path === '/api/items/item1') {
    return Response.json({
      id: 'item1',
      media: {
        metadata: { title: 'Show', imageUrl: 'http://img', feedUrl: 'http://private-feed?token=x' },
        episodes: [{
          id: 'e1', title: 'One', duration: 600, publishedAt: 5, audioTrack: { ino: 'ino1' },
          enclosure: { url: 'http://private-enclosure' },
          audioFile: { metadata: { path: '/podcasts/Show/one.mp3' } },
          description: 'long',
        }],
      },
    })
  }
  if (path === '/api/me/listening-sessions') return Response.json({ sessions: [] }, { status: sessionsStatus })
  throw new Error(`unexpected ${path}`)
}

test('loadEpisodes: returns exactly the Episode fields', async () => {
  await withFetch(async url => absFixture(String(url)), async () => {
    assert.deepEqual(await loadEpisodes(abs), [{
      id: 'e1', title: 'One', duration: 600, publishedAt: 5,
      startTime: 30, isFinished: false, lastUpdate: 7,
      audioTrack: { ino: 'ino1' },
      podcast: { title: 'Show', itemId: 'item1', coverUrl: 'http://img' },
    }])
  })
})

test('history: 502 when ABS answers the sessions request non-ok', async () => {
  const { find } = stubLibrary()
  for (const status of [401, 500]) {
    await withFetch(async url => absFixture(String(url), status), async () => {
      const res = stubRes()
      await find('get', '/api/history')({}, res, () => {})
      assert.equal(res.statusCode, 502)
      assert.deepEqual(res.body, { ok: false })
    })
  }
})

test('finishEpisode: a failed PATCH logs its status code and nothing of the body', async () => {
  const logged: string[] = []
  await finishEpisode(abs, 'i', 'e', 600, async (_url, init) =>
    init?.method === 'PATCH' ? new Response('{"secret":"feed?token=x"}', { status: 500 }) : new Response('{}'),
  m => logged.push(m))
  assert.equal(logged.length, 1)
  assert.match(logged[0], /500/)
  assert.doesNotMatch(logged[0], /secret|token/)
})

test('finishEpisode: a PATCH that throws is logged without its error', async () => {
  const logged: string[] = []
  await finishEpisode(abs, 'i', 'e', 600, async (_url, init) => {
    if (init?.method === 'PATCH') throw new Error('http://abs.test/secret')
    return new Response('{}')
  }, m => logged.push(m))
  assert.equal(logged.length, 1)
  assert.doesNotMatch(logged[0], /secret/)
})

test('finishEpisode: a good PATCH logs nothing', async () => {
  const logged: string[] = []
  await finishEpisode(abs, 'i', 'e', 600, async () => new Response('{}'), m => logged.push(m))
  assert.deepEqual(logged, [])
})

test('getJson: GETs base + path with the ABS headers and parses the answer', async () => {
  const seen: { url: string; headers: unknown }[] = []
  await withFetch(async (url, init) => {
    seen.push({ url: String(url), headers: init?.headers })
    return Response.json({ a: 1 })
  }, async () => {
    assert.deepEqual(await getJson(abs, '/api/me'), { a: 1 })
  })
  assert.deepEqual(seen, [{ url: 'http://abs.test/api/me', headers: { Authorization: 'Bearer t' } }])
})

test('getJson: a non-ok answer throws with its status and none of its body', async () => {
  await withFetch(async () => new Response('{"feedUrl":"http://private?token=x"}', { status: 503 }), async () => {
    await assert.rejects(getJson(abs, '/api/me'), (err: Error) => {
      assert.match(err.message, /503/)
      assert.doesNotMatch(err.message, /token|private/)
      return true
    })
  })
})

test('loadEpisodes: a non-ok /api/me answer fails the load instead of reading as no progress', async () => {
  await withFetch(async url => {
    if (new URL(String(url)).pathname === '/api/me') return Response.json({}, { status: 500 })
    return absFixture(String(url))
  }, async () => {
    await assert.rejects(loadEpisodes(abs))
  })
})

test('getJson: an ok answer that is not JSON throws with its status and none of its body', async () => {
  await withFetch(async () => new Response('<html>feed?token=abc123secret</html>', { status: 200 }), async () => {
    await assert.rejects(getJson(abs, '/api/me'), (err: Error) => {
      assert.equal(err.message, 'ABS answered 200 with unreadable JSON')
      assert.doesNotMatch(err.message, /html|token|secret/)
      return true
    })
  })
})

// ── GET /api/podcasts ────────────────────────────────────────────────────
// Two libraries (one of them not podcasts), two shows. The list endpoint's items
// carry what ABS's minified items do, private feed URL included.
const podcastsFixture = (url: string, fail?: string): Response => {
  const path = new URL(url).pathname
  if (path === fail) return Response.json({ feedUrl: 'http://private-feed?token=x' }, { status: 500 })
  if (path === '/api/libraries') {
    return Response.json({ libraries: [
      { id: 'books', mediaType: 'book' },
      { id: 'lib', mediaType: 'podcast' },
    ] })
  }
  if (path === '/api/libraries/lib/items') {
    return Response.json({ results: [
      { id: 'item1', media: { metadata: { title: 'Show', imageUrl: 'http://img', feedUrl: 'http://private-feed?token=x' } } },
      { id: 'item2', media: { metadata: { title: 'Other' } } },
    ] })
  }
  throw new Error(`unexpected ${path}`)
}

test('loadPodcasts: every show, exactly the PodcastSummary fields, from the list endpoints only', async () => {
  const seen: string[] = []
  await withFetch(async url => { seen.push(String(url)); return podcastsFixture(String(url)) }, async () => {
    assert.deepEqual(await loadPodcasts(abs), [
      { itemId: 'item1', title: 'Show', coverUrl: 'http://img' },
      { itemId: 'item2', title: 'Other', coverUrl: '' },
    ])
  })
  assert.deepEqual(seen, ['http://abs.test/api/libraries', 'http://abs.test/api/libraries/lib/items'])
})

test('podcasts route: answers the summaries and nothing of the ABS items', async () => {
  const { find } = stubLibrary()
  await withFetch(async url => podcastsFixture(String(url)), async () => {
    const res = stubRes()
    await find('get', '/api/podcasts')({}, res, () => {})
    assert.equal(res.statusCode, 200)
    assert.equal(JSON.stringify(res.body).includes('token'), false)
    assert.deepEqual(res.body, [
      { itemId: 'item1', title: 'Show', coverUrl: 'http://img' },
      { itemId: 'item2', title: 'Other', coverUrl: '' },
    ])
  })
})

test('podcasts route: 502 with none of the body when either ABS list fails', async () => {
  const { find } = stubLibrary()
  for (const fail of ['/api/libraries', '/api/libraries/lib/items']) {
    await withFetch(async url => podcastsFixture(String(url), fail), async () => {
      const res = stubRes()
      await find('get', '/api/podcasts')({}, res, () => {})
      assert.equal(res.statusCode, 502, fail)
      assert.deepEqual(res.body, { ok: false })
    })
  }
})

test('loadPodcasts: a library id is one encoded segment, and . or .. is never requested', async () => {
  const seen: string[] = []
  await withFetch(async url => {
    const path = new URL(String(url)).pathname
    seen.push(path)
    if (path === '/api/libraries') {
      return Response.json({ libraries: [
        { id: '..', mediaType: 'podcast' },
        { id: 'a/../b', mediaType: 'podcast' },
      ] })
    }
    return Response.json({ results: [{ id: 'i', media: { metadata: { title: 'T', imageUrl: 'u' } } }] })
  }, async () => {
    assert.deepEqual(await loadPodcasts(abs), [{ itemId: 'i', title: 'T', coverUrl: 'u' }])
  })
  assert.deepEqual(seen, ['/api/libraries', '/api/libraries/a%2F..%2Fb/items'])
})

test('loadPodcasts: an item without a string id is left out', async () => {
  await withFetch(async url => {
    const path = new URL(String(url)).pathname
    if (path === '/api/libraries') return Response.json({ libraries: [{ id: 'lib', mediaType: 'podcast' }] })
    return Response.json({ results: [{ media: { metadata: { title: 'No id' } } }, { id: 'ok' }] })
  }, async () => {
    assert.deepEqual(await loadPodcasts(abs), [{ itemId: 'ok', title: '', coverUrl: '' }])
  })
})

test('loadPodcasts: no libraries lists no shows', async () => {
  await withFetch(async () => Response.json({ libraries: [] }), async () => {
    assert.deepEqual(await loadPodcasts(abs), [])
  })
})

test('loadPodcasts: two podcast libraries list their shows in library order', async () => {
  await withFetch(async url => {
    const path = new URL(String(url)).pathname
    if (path === '/api/libraries') {
      return Response.json({ libraries: [{ id: 'one', mediaType: 'podcast' }, { id: 'two', mediaType: 'podcast' }] })
    }
    const lib = path.split('/')[3]
    return Response.json({ results: [{ id: `${lib}-item`, media: { metadata: { title: lib, imageUrl: '' } } }] })
  }, async () => {
    assert.deepEqual((await loadPodcasts(abs)).map(p => p.itemId), ['one-item', 'two-item'])
  })
})

test('podcasts route: an items answer without results is a 502', async () => {
  const { find } = stubLibrary()
  await withFetch(async url => {
    const path = new URL(String(url)).pathname
    if (path === '/api/libraries') return Response.json({ libraries: [{ id: 'lib', mediaType: 'podcast' }] })
    return Response.json({ total: 0 })
  }, async () => {
    const res = stubRes()
    await find('get', '/api/podcasts')({}, res, () => {})
    assert.equal(res.statusCode, 502)
    assert.deepEqual(res.body, { ok: false })
  })
})

test('loadPodcasts: an items answer without results rejects with a plain message', async () => {
  await withFetch(async url => {
    const path = new URL(String(url)).pathname
    if (path === '/api/libraries') return Response.json({ libraries: [{ id: 'lib', mediaType: 'podcast' }] })
    return Response.json({ total: 0 })
  }, async () => {
    await assert.rejects(loadPodcasts(abs), { message: 'ABS items list had no results' })
  })
})

test('loadPodcasts: a libraries answer without libraries rejects with a plain message', async () => {
  await withFetch(async () => Response.json({}), async () => {
    await assert.rejects(loadPodcasts(abs), { message: 'ABS library list had no libraries' })
  })
})

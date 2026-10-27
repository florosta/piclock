import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanupEpisode, finishEpisode, type Abs } from './library.ts'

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

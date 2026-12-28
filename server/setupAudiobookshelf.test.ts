import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setUpAudiobookshelf } from './setupAudiobookshelf.ts'

const account = { username: 'someone', password: 'a "quoted" \\ password' }

type Call = { path: string; body: any; auth?: string }

const fakeAbs = (failAt?: string) => {
  const calls: Call[] = []
  const answers: Record<string, unknown> = {
    '/login': { user: { id: 'u1', accessToken: 'session' } },
    '/api/api-keys': { apiKey: { apiKey: 'the-key' } },
  }
  const fetchFn = (async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname
    const auth = (init.headers as Record<string, string>).Authorization
    calls.push({ path, body: JSON.parse(init.body as string), auth })
    return path === failAt
      ? new Response(account.password, { status: 500 })
      : new Response(JSON.stringify(answers[path] ?? {}))
  }) as unknown as typeof fetch
  return { calls, fetchFn }
}

test('creates the account, the podcast library and the key, in that order', async () => {
  const { calls, fetchFn } = fakeAbs()
  assert.equal(await setUpAudiobookshelf('http://abs.test', account, fetchFn), 'the-key')
  assert.deepEqual(calls.map(c => c.path), ['/init', '/login', '/api/libraries', '/api/api-keys'])
  assert.deepEqual(calls[0].body, { newRoot: account })
  assert.equal(calls[2].body.mediaType, 'podcast')
  assert.equal(calls[3].body.userId, 'u1')
  assert.deepEqual(calls.map(c => c.auth), [undefined, undefined, 'Bearer session', 'Bearer session'])
})

test('an Audiobookshelf that already has an account stops it at once', async () => {
  const { calls, fetchFn } = fakeAbs('/init')
  await assert.rejects(setUpAudiobookshelf('http://abs.test', account, fetchFn), /creating the account.*500/)
  assert.equal(calls.length, 1)
})

test('a failure never repeats the answer, which could hold the password', async () => {
  const { fetchFn } = fakeAbs('/api/libraries')
  await assert.rejects(setUpAudiobookshelf('http://abs.test', account, fetchFn),
    (e: Error) => !e.message.includes(account.password))
})

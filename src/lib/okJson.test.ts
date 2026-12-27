import assert from 'node:assert/strict'
import { test } from 'node:test'
import { accepted, okJson } from './okJson.ts'

test('okJson: the contents of a good answer, and never those of a failed one', async () => {
  assert.deepEqual(await okJson(Response.json([1])), [1])
  assert.throws(() => okJson(Response.json({ message: 'inner words' }, { status: 502 })), { message: '502' })
})

test('accepted: false for a failed answer, and for none', async () => {
  const answers = [Promise.resolve(Response.json({})), Promise.resolve(Response.json({}, { status: 502 })), Promise.reject(new Error('down'))]
  assert.deepEqual(await Promise.all(answers.map(accepted)), [true, false, false])
})

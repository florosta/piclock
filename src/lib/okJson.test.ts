import assert from 'node:assert/strict'
import { test } from 'node:test'
import { okJson } from './okJson.ts'

test('okJson: the contents of a good answer, and never those of a failed one', async () => {
  assert.deepEqual(await okJson(Response.json([1])), [1])
  assert.throws(() => okJson(Response.json({ message: 'inner words' }, { status: 502 })), { message: '502' })
})

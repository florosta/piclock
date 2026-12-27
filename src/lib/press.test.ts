import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NEW_CONTENT_MS } from '../config/screen.ts'
import { pressedTooSoon } from './press.ts'

const shownAt = 10_000

test('a press just after something new came up is too soon', () => {
  assert.equal(pressedTooSoon(shownAt, shownAt), true)
  assert.equal(pressedTooSoon(shownAt + NEW_CONTENT_MS - 1, shownAt), true)
})

test('a press on what it replaced, ending on the new, is too soon as well', () => {
  assert.equal(pressedTooSoon(shownAt - 50, shownAt), true)
})

test('a press after that counts', () => {
  assert.equal(pressedTooSoon(shownAt + NEW_CONTENT_MS, shownAt), false)
})

test('nothing new has come up: every press counts', () => {
  assert.equal(pressedTooSoon(0, -Infinity), false)
})

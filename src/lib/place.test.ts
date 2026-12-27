import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newestPlace, placeToSend } from './place.ts'

test('an episode the clock has no place for starts from the list', () => {
  const listed = { position: 100, at: 1000 }
  assert.equal(newestPlace(undefined, listed), listed)
})

test('the clock\'s own place wins over a list from before it', () => {
  const own = { position: 300, at: 2000 }
  assert.equal(newestPlace(own, { position: 100, at: 1000 }), own)
})

test('a later place from another device wins, even one further back', () => {
  const listed = { position: 50, at: 3000 }
  assert.equal(newestPlace({ position: 300, at: 2000 }, listed), listed)
})

test('the clock\'s own save, dated a moment later by ABS, is not another device', () => {
  const own = { position: 300, at: 2000 }
  assert.equal(newestPlace(own, { position: 300, at: 2150 }), own)
})

test('on a tie the clock\'s own place stands', () => {
  const own = { position: 300, at: 2000 }
  assert.equal(newestPlace(own, { position: 100, at: 2000 }), own)
})

test('before the length is known, the place to send is the one it was to start from', () => {
  assert.deepEqual(
    placeToSend(100, { currentTime: 0, duration: NaN }, 600),
    { position: 100, duration: 600 },
  )
})

test('a length known but not yet acted on still sends the place it was to start from', () => {
  assert.deepEqual(
    placeToSend(100, { currentTime: 0, duration: 601 }, 600),
    { position: 100, duration: 600 },
  )
})

test('an episode to start from the beginning sends 0, with a length', () => {
  assert.deepEqual(
    placeToSend(0, { currentTime: 0, duration: NaN }, 600),
    { position: 0, duration: 600 },
  )
})

test('once started, the place to send is where the audio is', () => {
  assert.deepEqual(
    placeToSend(null, { currentTime: 250, duration: 601 }, 600),
    { position: 250, duration: 601 },
  )
})

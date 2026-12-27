import test from 'node:test'
import assert from 'node:assert/strict'
import { fitInk } from './fitInk.ts'

const box = { width: 98, height: 32 }

test('wide ink fills the width', () => {
  assert.equal(fitInk({ left: 0, right: 4, ascent: 0.7, descent: 0, advance: 4 }, box).size, 24.5)
})

test('narrow ink stops at the height', () => {
  assert.equal(fitInk({ left: 0, right: 2, ascent: 0.75, descent: 0.05, advance: 2 }, box).size, 40)
})

test('ink to one side of its layout is moved to the middle', () => {
  const ink = { ascent: 1, descent: 0, advance: 3 }
  assert.equal(fitInk({ ...ink, left: 0, right: 2 }, box).right, 0.5)
  assert.equal(fitInk({ ...ink, left: 0.5, right: 3 }, box).right, 0.25)
  assert.equal(fitInk({ ...ink, left: 0, right: 3 }, box).right, 0)
})

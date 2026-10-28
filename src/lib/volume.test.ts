import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stepVolume } from './volume.ts'

test('stepVolume moves by the step', () => {
  assert.equal(stepVolume(50, 5), 55)
  assert.equal(stepVolume(50, -5), 45)
})

test('stepVolume stops at the edges', () => {
  assert.equal(stepVolume(100, 5), 100)
  assert.equal(stepVolume(0, -5), 0)
  assert.equal(stepVolume(98, 5), 100)
  assert.equal(stepVolume(3, -5), 0)
  assert.equal(stepVolume(0, 5), 5)
  assert.equal(stepVolume(100, -5), 95)
})

test('stepVolume from a value off the step keeps the offset, rounded', () => {
  assert.equal(stepVolume(52, 5), 57)
  assert.equal(stepVolume(52, -5), 47)
  assert.equal(stepVolume(52.4, 5), 57)
  assert.equal(stepVolume(52.6, -5), 48)
})

test('stepVolume treats NaN as 0', () => {
  assert.equal(stepVolume(NaN, 5), 5)
  assert.equal(stepVolume(NaN, -5), 0)
})

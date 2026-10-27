import { test } from 'node:test'
import assert from 'node:assert/strict'
import { snapsOpen, swipeAxis, swipeOffset } from './swipe.ts'

test('swipeAxis: within the slop it is still a tap', () => {
  assert.equal(swipeAxis(0, 0, 12), 'undecided')
  assert.equal(swipeAxis(-12, 0, 12), 'undecided')
  assert.equal(swipeAxis(-8, 8, 12), 'undecided')   // hypot ~11.3
})

test('swipeAxis: past the slop, more sideways than vertical is horizontal', () => {
  assert.equal(swipeAxis(-13, 0, 12), 'horizontal')
  assert.equal(swipeAxis(13, 0, 12), 'horizontal')
  assert.equal(swipeAxis(-20, 10, 12), 'horizontal')
})

test('swipeAxis: past the slop, vertical or diagonal is vertical', () => {
  assert.equal(swipeAxis(0, 13, 12), 'vertical')
  assert.equal(swipeAxis(5, -20, 12), 'vertical')
  assert.equal(swipeAxis(-10, 10, 12), 'vertical')  // a tie is not a swipe
})

test('swipeOffset follows the finger and clamps to closed and to the reveal', () => {
  assert.equal(swipeOffset(0, -50, 200), -50)
  assert.equal(swipeOffset(0, 30, 200), 0)          // a closed row does not slide right
  assert.equal(swipeOffset(0, -500, 200), -200)     // no further than the reveal
  assert.equal(swipeOffset(-200, 80, 200), -120)    // an open row swiped back
  assert.equal(swipeOffset(-200, 400, 200), 0)
})

test('snapsOpen: open only past half the reveal', () => {
  assert.equal(snapsOpen(0, 200), false)
  assert.equal(snapsOpen(-100, 200), false)
  assert.equal(snapsOpen(-101, 200), true)
  assert.equal(snapsOpen(-200, 200), true)
})

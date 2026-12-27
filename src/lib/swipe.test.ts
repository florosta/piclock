import { test } from 'node:test'
import assert from 'node:assert/strict'
import { snapsOpen, swipeAxis, swipedWay, swipeOffset } from './swipe.ts'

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

// What the row does on pointer-up: the offset it was dragged to decides the snap.
const releasedOpen = (startOffset: number, dx: number, width: number) =>
  snapsOpen(swipeOffset(startOffset, dx, width), width)

test('pointer-up: a closed row snaps open only once dragged past half the reveal', () => {
  assert.equal(releasedOpen(0, -80, 200), false)
  assert.equal(releasedOpen(0, -100, 200), false)
  assert.equal(releasedOpen(0, -101, 200), true)
  assert.equal(releasedOpen(0, -900, 200), true)   // clamped to the reveal, still open
  assert.equal(releasedOpen(0, 300, 200), false)   // a rightward drag on a closed row
})

test('pointer-up: an open row snaps closed once dragged back past half the reveal', () => {
  assert.equal(releasedOpen(-200, 60, 200), true)
  assert.equal(releasedOpen(-200, 99, 200), true)
  assert.equal(releasedOpen(-200, 100, 200), false)
  assert.equal(releasedOpen(-200, 900, 200), false)
  assert.equal(releasedOpen(-200, -50, 200), true) // pushed further left, it stays open
})

test('swipedWay: the way it went, once it has gone far enough', () => {
  assert.equal(swipedWay(96, 0, 'horizontal', 96), 'right')
  assert.equal(swipedWay(-96, 0, 'horizontal', 96), 'left')
  assert.equal(swipedWay(95, 0, 'horizontal', 96), null)
  assert.equal(swipedWay(-95, 0, 'horizontal', 96), null)
})

test('swipedWay: a tap or a scroll is not a swipe, however far it ends', () => {
  assert.equal(swipedWay(0, 0, 'undecided', 96), null)
  assert.equal(swipedWay(300, 0, 'vertical', 96), null)
})

test('swipedWay: it must end further sideways than up or down', () => {
  assert.equal(swipedWay(100, 300, 'horizontal', 96), null)
  assert.equal(swipedWay(-100, -100, 'horizontal', 96), null)
  assert.equal(swipedWay(100, -99, 'horizontal', 96), 'right')
})

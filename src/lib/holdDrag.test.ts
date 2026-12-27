import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dragTo, dropOf, HOLD_MS, holdAfter, placeOf, type Hold, type HoldEvent } from './holdDrag.ts'

const SLOP = 12
const after = (...events: HoldEvent[]) =>
  events.reduce<Hold | null>((hold, event) => holdAfter(hold, event, SLOP), null)
const down: HoldEvent = { type: 'down', x: 100, y: 100 }
const move = (x: number, y = 100): HoldEvent => ({ type: 'move', x, y })
const long: HoldEvent = { type: 'long', from: 600 }
const place = (hold: Hold | null) => placeOf(hold, 372, 3720)

test('dragTo: the whole width is the whole episode, counted from where the place was', () => {
  const drag = (from: number, dx: number) => dragTo({ from, dx, width: 372, duration: 3720 })
  assert.equal(drag(600, 0), 600)
  assert.equal(drag(600, 10), 700)
  assert.equal(drag(600, -10), 500)
  assert.equal(drag(0, 372), 3720)
})

test('dragTo: never outside the episode', () => {
  assert.equal(dragTo({ from: 600, dx: -900, width: 372, duration: 3720 }), 0)
  assert.equal(dragTo({ from: 600, dx: 900, width: 372, duration: 3720 }), 3720)
  assert.equal(dragTo({ from: 9000, dx: 0, width: 372, duration: 3720 }), 3720)
})

test('a press becomes a hold after 400 ms, and shows no place before', () => {
  assert.equal(HOLD_MS, 400)
  assert.equal(place(after(down)), null)
  assert.equal(place(after(down, move(112))), null)
  assert.equal(place(after(down, long)), 600)
})

test('more than 12 px sooner cancels it, whichever way, and it cannot become one later', () => {
  assert.notEqual(after(down, move(112)), null)
  assert.equal(after(down, move(113)), null)
  assert.equal(after(down, move(100, 113)), null)
  assert.equal(after(down, move(113), move(100), long), null)
})

test('held, it is counted from where the finger was then, however far it goes', () => {
  assert.equal(place(after(down, move(110), long)), 600)
  assert.equal(place(after(down, move(110), long, move(120))), 700)
  assert.equal(place(after(down, long, move(100, 500), move(-900, 700))), 0)
  assert.equal(place(after(down, long, move(-900), move(110))), 700)
})

test('held, 4 px either way is a finger that trembles: the place holds, and letting go seeks nowhere', () => {
  for (const x of [104, 96]) {
    const hold = after(down, long, move(x))
    assert.equal(place(hold), 600)
    assert.equal(dropOf(hold, 372, 3720), null)
  }
  assert.equal(dropOf(after(down, move(110), long, move(114)), 372, 3720), null)
})

test('held, past 4 px it follows the finger from then on, however close it comes back', () => {
  assert.equal(place(after(down, long, move(105))), 650)
  assert.equal(place(after(down, long, move(95))), 550)
  assert.equal(place(after(down, long, move(105), move(102))), 620)
  assert.equal(dropOf(after(down, long, move(105), move(102)), 372, 3720), 620)
})

test('let go, it seeks to its place once the finger has moved, even back to where it began', () => {
  const drop = (hold: Hold | null) => dropOf(hold, 372, 3720)
  assert.equal(drop(after(down)), null)
  assert.equal(drop(after(down, long)), null)
  assert.equal(drop(after(down, move(110), long)), null)
  assert.equal(drop(after(down, move(110), long, move(110))), null)
  assert.equal(drop(after(down, long, move(110))), 700)
  assert.equal(drop(after(down, long, move(110), move(100))), 600)
})

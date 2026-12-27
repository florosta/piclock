import { test } from 'node:test'
import assert from 'node:assert/strict'
import { barAfter, barCloses, barOpen, type Bar, type BarEvent } from './sideBar.ts'

const shut: Bar = { opened: false, playing: false, held: false }
const after = (...events: BarEvent[]) => events.reduce(barAfter, shut)
const open = (bar: Bar) => barOpen(bar, false)

test('a tap opens it, with the time to close running, and a second closes it', () => {
  assert.equal(open(shut), false)
  assert.equal(open(after('tap')), true)
  assert.equal(barCloses(after('tap')), true)
  assert.equal(open(after('tap', 'tap')), false)
  assert.equal(barCloses(after('tap', 'tap')), false)
})

test('while playing it is open, a tap changes nothing and nothing closes it', () => {
  const bar = after('play')
  assert.equal(open(bar), true)
  assert.deepEqual(barAfter(bar, 'tap'), bar)
  assert.equal(barCloses(bar), false)
  assert.equal(open(barAfter(bar, 'idle')), true)
})

test('when playing stops it stays open, with the time to close running', () => {
  const bar = after('play', 'stop')
  assert.equal(open(bar), true)
  assert.equal(barCloses(bar), true)
  assert.equal(open(barAfter(bar, 'idle')), false)
})

test('a stop with nothing playing opens nothing', () => {
  assert.deepEqual(after('stop'), shut)
})

test('a held finger stops the time to close, and lifting it starts it afresh', () => {
  const held = after('tap', 'down')
  assert.equal(barCloses(held), false)
  assert.equal(open(barAfter(held, 'idle')), true)
  assert.equal(barCloses(barAfter(held, 'up')), true)
})

test('waking opens it', () => {
  assert.equal(open(after('wake')), true)
  assert.equal(barCloses(after('wake')), true)
  assert.equal(open(after('tap', 'wake')), true)
})

test('still hides it, even while playing, and waking then shows it', () => {
  const bar = after('play')
  assert.equal(barOpen(bar, true), false)
  assert.equal(barOpen(after('tap'), true), false)
  assert.equal(barOpen(barAfter(bar, 'wake'), false), true)
})

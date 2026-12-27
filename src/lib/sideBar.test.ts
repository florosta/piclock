import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FAINT, PALE } from '../config/clock.ts'
import { COLOURS } from '../config/colours.ts'
import { contrast, mix } from './colours.ts'
import { alarmText, barAfter, barCloses, barOpen, controlsFill, panelAfter, placeText, type Bar, type BarEvent } from './sideBar.ts'

const shut: Bar = { opened: false, playing: false, panel: false, fingers: 0 }
const after = (...events: BarEvent[]) => events.reduce(barAfter, shut)
const open = (bar: Bar) => barOpen(bar, false)

test('a tap opens it, with the time to close running, and a second closes it', () => {
  assert.equal(open(shut), false)
  assert.equal(open(after('tap')), true)
  assert.equal(barCloses(after('tap')), true)
  assert.equal(open(after('tap', 'tap')), false)
  assert.equal(barCloses(after('tap', 'tap')), false)
})

test('a swipe shows or hides it, and does nothing if that is how it is', () => {
  assert.equal(open(after('show')), true)
  assert.equal(barCloses(after('show')), true)
  assert.deepEqual(after('show', 'show'), after('show'))
  assert.equal(open(after('show', 'hide')), false)
  assert.deepEqual(after('hide'), shut)
})

test('a swipe changes nothing while playing or beside a panel, then or later', () => {
  for (const bar of [after('play'), after('tap', 'panel')])
    for (const event of ['show', 'hide'] as const) assert.deepEqual(barAfter(bar, event), bar)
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

test('with two fingers down, it is held until the last one lifts', () => {
  const two = after('tap', 'down', 'join')
  assert.equal(barCloses(two), false)
  assert.equal(barCloses(barAfter(two, 'up')), false)
  assert.equal(barCloses(after('tap', 'down', 'join', 'up', 'up')), true)
})

test('a lift that was missed does not hold it open past the next touch', () => {
  assert.equal(barCloses(after('tap', 'down', 'down', 'up')), true)
  assert.equal(barCloses(after('tap', 'up', 'down')), false)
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

test('while a panel is open it stays open, whatever else happens', () => {
  const bar = after('tap', 'panel')
  assert.equal(barCloses(bar), false)
  for (const event of ['tap', 'idle', 'stop', 'down', 'up', 'wake'] as const)
    assert.equal(open(barAfter(bar, event)), true, event)
  assert.equal(open(after('play', 'panel', 'stop', 'tap', 'idle')), true)
  assert.equal(barOpen(bar, true), true)
})

test('when a panel closes it stays open, with the time to close running', () => {
  for (const bar of [after('tap', 'panel', 'panelGone'), after('play', 'panel', 'stop', 'panelGone')]) {
    assert.equal(open(bar), true)
    assert.equal(barCloses(bar), true)
    assert.equal(open(barAfter(bar, 'idle')), false)
  }
})

test('a panel that closes while the face is still leaves only the time', () => {
  assert.equal(barOpen(after('tap', 'panel', 'panelGone'), true), false)
})

test('a panel\'s key opens it, closes it if it is open, and swaps it for another', () => {
  assert.equal(panelAfter(null, 'house'), 'house')
  assert.equal(panelAfter('house', 'house'), null)
  assert.equal(panelAfter('house', 'alarms'), 'alarms')
})

const timed = { playing: true, sleepTimer: 600, elapsed: 300, duration: 1200 }

test('controlsFill: playing, solid to the place and pale to where the sleep timer stops', () => {
  assert.deepEqual(controlsFill(timed), { fill: 0.25, paleTo: 0.75 })
  // A skip back, and the stop comes back with it.
  assert.deepEqual(controlsFill({ ...timed, elapsed: 0 }), { fill: 0, paleTo: 0.5 })
})

test('controlsFill: paused, the place stays and nothing is pale', () => {
  for (const sleepTimer of [600, null])
    assert.deepEqual(controlsFill({ ...timed, playing: false, sleepTimer }), { fill: 0.25, paleTo: 0.25 })
})

test('controlsFill: with no timer, pale to the end', () => {
  assert.deepEqual(controlsFill({ ...timed, sleepTimer: null }), { fill: 0.25, paleTo: 1 })
})

test('controlsFill: a timer that outlasts the episode, pale to the end', () => {
  assert.deepEqual(controlsFill({ ...timed, sleepTimer: 1800 }), { fill: 0.25, paleTo: 1 })
})

test('controlsFill: with no length, nothing solid; playing, all of it pale, and paused, none', () => {
  for (const duration of [0, NaN]) {
    assert.deepEqual(controlsFill({ ...timed, duration }), { fill: 0, paleTo: 1 })
    assert.deepEqual(controlsFill({ ...timed, duration, playing: false }), { fill: 0, paleTo: 0 })
  }
})

test('controlsFill: a place outside the episode is kept within it', () => {
  assert.deepEqual(controlsFill({ ...timed, elapsed: 1300 }), { fill: 1, paleTo: 1 })
  assert.equal(controlsFill({ ...timed, elapsed: -5 }).fill, 0)
})

test('placeText: minutes and seconds, past the hour too', () => {
  assert.deepEqual([0, 9.9, 892, 2290, 6130].map(placeText), ['0:00', '0:09', '14:52', '38:10', '102:10'])
})

test('alarmText: the time alone, its day if it has one, and dashes for none', () => {
  assert.deepEqual(alarmText({ time: '07:30', day: null }), { time: '07:30', day: null, label: 'Alarms, next at 07:30' })
  assert.deepEqual(alarmText({ time: '07:30', day: 2 }), { time: '07:30', day: 'Tue', label: 'Alarms, next on Tuesday at 07:30' })
  assert.deepEqual(alarmText(null), { time: '––:––', day: null, label: 'Alarms, none set' })
})

test('alarmText: until the alarms are known, no time, and not that there is none', () => {
  assert.deepEqual(alarmText(undefined), { time: '', day: null, label: 'Alarms' })
})

test('the pale and fainter parts of the controls: what is on them reads, on every colour', () => {
  for (const { ground, ink } of COLOURS)
    for (const part of [PALE, FAINT])
      assert.ok(contrast(ink, mix(ground, ink, part)) >= 4.5, `${ground} ${part}`)
})

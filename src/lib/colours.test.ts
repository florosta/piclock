import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { COLOURS, KEY_STEP, LIGHT_COLOURS, NEAR_BLACK, WARM_WHITE } from '../config/colours.ts'
import { contrast, darkBehind, mix, pairAt, stillPairAt } from './colours.ts'

test('contrast: the WCAG ratio, either way round', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21)
  assert.equal(contrast('#ffffff', '#000000'), 21)
  assert.equal(contrast('#777777', '#777777'), 1)
  assert.equal(contrast('#777777', '#ffffff').toFixed(2), '4.48')
})

test('mix: that much of the second colour, in sRGB', () => {
  assert.equal(mix('#000000', '#ffffff', 0), '#000000')
  assert.equal(mix('#000000', '#ffffff', 1), '#ffffff')
  assert.equal(mix('#000000', '#ff8000', 0.25), '#402000')
})

test('every colour reads: 7 on the clock', () => {
  for (const { ground, ink } of COLOURS) assert.ok(contrast(ground, ink) >= 7, ground)
})

test('the alarm\'s Snooze key, a step from its ground, keeps its words at 4.5', () => {
  for (const pair of COLOURS) {
    const { ground, ink } = darkBehind(pair)
    assert.ok(contrast(mix(ground, ink, KEY_STEP), ink) >= 4.5, pair.ground)
  }
})

test('a panel in colour: its words read at 4.5 in every pair, the marks on its keys at 3', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')
  const share = (shade: string) =>
    Number(css.match(`${shade}: color-mix\\(in srgb, var\\(--ink\\) (\\d+)%, var\\(--ground\\)\\)`)?.[1]) / 100
  const [row, rowKey, quiet, quietOn] = ['--row', '--row-key', '--quiet', '--quiet-on'].map(share)
  for (const { ground, ink } of COLOURS) {
    const tone = (inkShare: number) => mix(ground, ink, inkShare)
    const reads = (on: number, words: number, least = 4.5) =>
      assert.ok(contrast(tone(on), tone(words)) >= least, `${ground}: ${words} on ${on}`)
    reads(0, quiet)
    reads(row, quiet)
    reads(row, 1)
    reads(1, quietOn)
    reads(rowKey, 1, 3)
  }
})

test('the loop runs through midnight', () => {
  assert.equal(COLOURS.length, 24)
  assert.equal(LIGHT_COLOURS.length, 6)
  assert.deepEqual(pairAt(1439), COLOURS[23])
  assert.deepEqual(pairAt(1440), pairAt(0))
  assert.deepEqual(stillPairAt(1440), stillPairAt(0))
})

test('the numbers take turns: black one minute, white the next, through midnight', () => {
  for (let minute = 0; minute < 1440; minute++)
    assert.notEqual(pairAt(minute).ink, pairAt(minute + 1).ink, `minute ${minute}`)
})

test('the still colours: near-black ink, the light ones in turn', () => {
  assert.ok(LIGHT_COLOURS.every(pair => pair.ink === NEAR_BLACK && COLOURS.includes(pair)))
  assert.deepEqual([0, 1, 5, 6].map(stillPairAt), [0, 1, 5, 0].map(i => LIGHT_COLOURS[i]))
})

test('darkBehind: the darker colour is the ground', () => {
  for (const pair of COLOURS) {
    const { ground, ink } = darkBehind(pair)
    assert.ok(contrast(ground, '#000000') <= contrast(ink, '#000000'), pair.ground)
    assert.deepEqual([ground, ink].sort(), [pair.ground, pair.ink].sort())
  }
  const light = { ground: WARM_WHITE, ink: NEAR_BLACK }
  assert.deepEqual(darkBehind(light), { ground: NEAR_BLACK, ink: WARM_WHITE })
})

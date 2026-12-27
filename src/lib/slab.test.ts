import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STAGE } from '../config/clock.ts'
import { flatness, leastSize, slabPath, type Box } from './slab.ts'
import { boxesAt, digitsAt } from './stacks.ts'

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
const toRows = (v: number) => Math.round(v / STAGE.row) * STAGE.row
const sizes = (d: number) => [leastSize(d), { w: 304, h: toRows(330) }, { w: 600, h: toRows(400) }]

type Line = [[number, number], [number, number]]

/** Every point of a path, and the straight lines between them, the closing ones included. */
function trace(path: string) {
  const points: [number, number][] = []
  const lines: Line[] = []
  let start: [number, number] = [0, 0]
  let at = start
  for (const [, command, args] of path.matchAll(/([MLAZ])([^MLAZ]*)/g)) {
    const numbers = args.trim().split(/\s+/).map(Number)
    const to = command === 'Z' ? start : numbers.slice(-2) as [number, number]
    if (command === 'L' || command === 'Z') lines.push([at, to])
    if (command === 'M') start = to
    if (command !== 'Z') points.push(to)
    at = to
  }
  return { points, lines }
}

/** A digit's outline, and the holes inside it: the first shape of its path, and the rest. */
function shapes(path: string) {
  const [outline, ...holes] = path.match(/M[^Z]*Z/g)!.map(trace)
  return { outline, holes }
}

const onSteps = (lines: Line[], step: number, where: string) => {
  const across = lines.filter(([a, b]) => a[1] === b[1])
  assert.ok(across.length >= 2, where)
  for (const [[, y]] of across) assert.equal(y % step, 0, `${where}: y ${y}`)
  for (const [a, b] of lines) assert.ok(a[0] === b[0] || a[1] === b[1], `${where}: ${a} to ${b}`)
}

// A flat hole is one row high, so off the rows the rising colour would cut it in half. An upright
// one is four rows high and is crossed wherever it is, so it may be half a row off.
function checkEdges(d: number, box: Box) {
  const where = `${d} at ${box.w}x${box.h}`
  const { outline, holes } = shapes(slabPath(d, box))
  onSteps(outline.lines, STAGE.row, where)
  const step = d === 8 || d === 9 ? STAGE.row : STAGE.row / 2
  for (const hole of holes) onSteps(hole.lines, step, `${where}, a hole`)
}

function checkSides(d: number, box: Box) {
  const { points } = trace(slabPath(d, box))
  const xs = points.map(p => p[0])
  const ys = points.map(p => p[1])
  const sides = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const due = [box.x, box.x + box.w, box.y, box.y + box.h]
  // A path is written to two places, and a box's x and width need not be.
  assert.ok(sides.every((side, i) => Math.abs(side - due[i]) < 0.01), `${d} at ${box.w}x${box.h}: ${sides}, not ${due}`)
}

const atTestSizes = DIGITS.flatMap(d => sizes(d).map(({ w, h }) => [d, { x: 24, y: 36, w, h }] as const))

// Every box of the day, bar open and closed: between them they take each way the digits are drawn.
const asDrawn = Array.from({ length: 1440 }, (_, n) => n).flatMap(n =>
  [STAGE.width, STAGE.width - STAGE.bar].flatMap(width =>
    boxesAt(n, width).map((box, i) => [digitsAt(n)[i], box] as const)))

test('across, an outline and a flat hole are on the rows, an upright hole at most half a row off; nothing slants', () => {
  for (const [d, box] of [...atTestSizes, ...asDrawn]) checkEdges(d, box)
})

test('a digit stays in its box and touches all four sides', () => {
  for (const [d, box] of [...atTestSizes, ...asDrawn]) checkSides(d, box)
})

test('a hole is one size in every box: upright in 0 and 6, flat in 8 and 9', () => {
  const upright = '12x48', flat = '48x12'
  const due = [[upright], [], [], [], [], [], [upright], [], [flat, flat], [flat]]
  const span = (at: number[]) => Math.round(Math.max(...at) - Math.min(...at))
  for (const [d, box] of [...atTestSizes, ...asDrawn]) {
    const found = shapes(slabPath(d, box)).holes.map(({ points }) =>
      `${span(points.map(p => p[0]))}x${span(points.map(p => p[1]))}`)
    assert.deepEqual(found, due[d], `${d} at ${box.w}x${box.h}`)
  }
})

test('the least a digit reads at', () => {
  assert.deepEqual(DIGITS.map(d => leastSize(d).w), [120, 144, 120, 120, 168, 120, 120, 144, 120, 120])
  assert.deepEqual(DIGITS.map(d => leastSize(d).h), [132, 204, 156, 192, 180, 156, 156, 156, 192, 156])
})

test('flatness: each digit has its own widest shape, and a 0 none', () => {
  const at = (d: number, w: number) => flatness(d, { x: 0, y: 0, w, h: 100 })
  assert.deepEqual([at(1, 210), at(4, 240), at(7, 250), at(2, 400)], [1, 1, 1, 1])
  assert.ok(at(2, 401) > 1)
  assert.equal(at(0, 100_000), 0)
})

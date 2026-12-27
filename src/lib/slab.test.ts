import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STAGE } from '../config/clock.ts'
import { flatness, leastSize, slabPath, type Box } from './slab.ts'

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
const toRows = (v: number) => Math.round(v / STAGE.row) * STAGE.row
const sizes = (d: number) => [leastSize(d), { w: 304, h: toRows(330) }, { w: 600, h: toRows(400) }]

/** Every point of a path, and the straight lines between them, the closing ones included. */
function trace(path: string) {
  const points: [number, number][] = []
  const lines: [[number, number], [number, number]][] = []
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

test('every straight edge across is on a row, and nothing slants', () => {
  for (const d of DIGITS) for (const { w, h } of sizes(d)) {
    const { lines } = trace(slabPath(d, { x: 24, y: 36, w, h }))
    const across = lines.filter(([a, b]) => a[1] === b[1])
    assert.ok(across.length >= 2, `${d} at ${w}x${h}`)
    for (const [[, y]] of across) assert.equal(y % STAGE.row, 0, `${d} at ${w}x${h}: y ${y}`)
    for (const [a, b] of lines) assert.ok(a[0] === b[0] || a[1] === b[1], `${d} at ${w}x${h}: ${a} to ${b}`)
  }
})

test('a digit stays in its box and touches all four sides', () => {
  for (const d of DIGITS) for (const { w, h } of sizes(d)) {
    const box: Box = { x: 24, y: 36, w, h }
    const { points } = trace(slabPath(d, box))
    const xs = points.map(p => p[0])
    const ys = points.map(p => p[1])
    assert.deepEqual(
      [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
      [box.x, box.x + w, box.y, box.y + h], `${d} at ${w}x${h}`)
  }
})

test('the least a digit reads at', () => {
  assert.deepEqual(DIGITS.map(d => leastSize(d).w), [120, 120, 120, 120, 144, 120, 120, 144, 120, 120])
  assert.deepEqual(DIGITS.map(d => leastSize(d).h), [132, 180, 156, 168, 156, 156, 156, 156, 168, 156])
})

test('flatness: each digit has its own widest shape, and a 0 none', () => {
  const at = (d: number, w: number) => flatness(d, { x: 0, y: 0, w, h: 100 })
  assert.deepEqual([at(1, 210), at(4, 240), at(7, 250), at(2, 400)], [1, 1, 1, 1])
  assert.ok(at(2, 401) > 1)
  assert.equal(at(0, 100_000), 0)
})

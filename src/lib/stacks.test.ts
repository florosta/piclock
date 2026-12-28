import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BLACK_ROOM, GLIDE_MS, STAGE, SWAP_MS } from '../config/clock.ts'
import { flatness, leastSize, slabPath, type Box } from './slab.ts'
import { STACK_COUNT, boxesAt, digitsAt, glideAt, sameBoxes, stackAt, twoByTwo } from './stacks.ts'

const GAPS = [0, 12, 24, 36]
const WIDTHS = [STAGE.width, STAGE.width - STAGE.bar]
// And with the side bar open in black and white, which no stack is chosen for: they must read all the same.
const DRAWN = [...WIDTHS, STAGE.width - STAGE.bar - BLACK_ROOM]
const everyMinute = Array.from({ length: 1440 }, (_, n) => n)
const TWO_COLUMNS = 2  // the plain two by two whose columns break at different heights

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

const onRows = (b: Box) => b.y % STAGE.row === 0 && b.h % STAGE.row === 0

test('digitsAt: hours and minutes, a digit each', () => {
  assert.deepEqual([0, 754, 1439].map(digitsAt), [[0, 0, 0, 0], [1, 2, 3, 4], [2, 3, 5, 9]])
})

test('no line across the screen meets more than two digits', () => {
  for (const gap of GAPS) for (const n of everyMinute) for (const w of DRAWN) {
    const boxes = boxesAt(n, w, gap)
    for (let y = STAGE.row / 2; y < STAGE.height; y += STAGE.row)
      assert.ok(boxes.filter(b => b.y < y && b.y + b.h > y).length <= 2, `${n} at ${w}, gap ${gap}, y ${y}`)
  }
})

test('boxes are on the rows, on the screen, apart, and big enough to read', () => {
  for (const gap of GAPS) for (const n of everyMinute) for (const width of DRAWN) {
    const boxes = boxesAt(n, width, gap)
    const digits = digitsAt(n)
    assert.equal(boxes.length, 4)
    boxes.forEach((b, i) => {
      const where = `${n} at ${width}, gap ${gap}, digit ${i}: ${JSON.stringify(b)}`
      assert.ok(onRows(b), where)
      assert.ok(b.x >= STAGE.edge && b.x + b.w <= width - STAGE.edge + 0.01, where)
      assert.ok(b.y >= STAGE.edge && b.y + b.h <= STAGE.height - STAGE.edge, where)
      assert.ok(boxes.slice(i + 1).every(other => !overlap(b, other)), where)
      assert.ok(b.w >= leastSize(digits[i], gap).w && b.h >= leastSize(digits[i], gap).h, where)
      assert.ok(flatness(digits[i], b) <= 1, where)
    })
  }
})

test('never the same stack two minutes running, midnight included', () => {
  for (const gap of GAPS) for (const n of everyMinute)
    assert.notEqual(stackAt(n, gap), stackAt((n + 1) % 1440, gap), `${n}, gap ${gap}`)
})

// One digit the full width of the face is too flat, so the four high never gets a turn.
test('every stack but the four high gets its turn', () => {
  const FOUR_HIGH = 3
  const due = Array.from({ length: STACK_COUNT }, (_, k) => k).filter(k => k !== FOUR_HIGH)
  for (const gap of GAPS)
    assert.deepEqual([...new Set(everyMinute.map(n => stackAt(n, gap)))].sort(), due, `gap ${gap}`)
})

test('read across in rows, the digits are in order', () => {
  for (const gap of GAPS) for (const n of everyMinute) for (const w of DRAWN) {
    const boxes = boxesAt(n, w, gap)
    if (stackAt(n, gap) === TWO_COLUMNS) {
      const [a, b, c, d] = boxes
      assert.ok(a.x < b.x && c.x < d.x && a.y < c.y && b.y < d.y, `${n} at ${w}, gap ${gap}`)
      continue
    }
    const read = boxes.map((box, digit) => ({ ...box, digit })).sort((a, b) => a.y - b.y || a.x - b.x)
    assert.deepEqual(read.map(box => box.digit), [0, 1, 2, 3], `${n} at ${w}, gap ${gap}`)
  }
})

test('a minute always looks the same, whatever was asked for before it', async () => {
  // A second copy of the module has nothing cached, and is asked from the end of the day back,
  // one gap after another.
  const fresh: typeof import('./stacks.ts') = await import(`${'./stacks.ts'}?fresh`)
  assert.notEqual(fresh.stackAt, stackAt)
  for (const n of everyMinute.toReversed()) for (const gap of GAPS.toReversed()) {
    assert.equal(fresh.stackAt(n, gap), stackAt(n, gap), `${n}, gap ${gap}`)
    assert.deepEqual(fresh.boxesAt(n, WIDTHS[1], gap), boxesAt(n, WIDTHS[1], gap), `${n}, gap ${gap}`)
  }
})

test('twoByTwo: two above two, a gap apart both ways, on the rows and filling the area', () => {
  // What a row each cannot share goes to the lower row: one row, or none.
  for (const [area, lower] of [[{ x: 316, y: 24, w: 648, h: 672 }, 336], [{ x: 300, y: 36, w: 640, h: 660 }, 324]] as const) {
    const boxes = twoByTwo(area, STAGE.gap)
    const [a, b, c, d] = boxes
    assert.equal(new Set(boxes.map(box => box.w)).size, 1)
    assert.deepEqual([a.h, b.h, c.h, d.h], [324, 324, lower, lower])
    assert.ok(boxes.every(onRows), JSON.stringify(boxes))
    assert.deepEqual([a.x, a.y, d.x + d.w, d.y + d.h], [area.x, area.y, area.x + area.w, area.y + area.h])
    assert.deepEqual([b.y, c.x, d.x, d.y], [a.y, a.x, b.x, c.y])
    assert.deepEqual([b.x - (a.x + a.w), c.y - (a.y + a.h)], [STAGE.gap, STAGE.gap])
  }
})

test('twoByTwo: at every gap', () => {
  for (const gap of GAPS) {
    const [a, b, c, d] = twoByTwo({ x: 316, y: 24, w: 648, h: 672 }, gap)
    assert.deepEqual([b.x - (a.x + a.w), c.y - (a.y + a.h), d.x + d.w, d.y + d.h], [gap, gap, 964, 696])
    assert.ok([a, b, c, d].every(onRows), `gap ${gap}`)
  }
})

test('glideAt: starts where the boxes are, ends exactly where they are going, and slows as it lands', () => {
  const from = boxesAt(754, STAGE.width, STAGE.gap), to = boxesAt(755, STAGE.width, STAGE.gap)
  assert.deepEqual(glideAt(from, to, 0), from)
  assert.equal(glideAt(from, to, 1), to)
  const [a] = glideAt([{ x: 0, y: 0, w: 100, h: 200 }], [{ x: 100, y: 200, w: 200, h: 100 }], 0.5)
  assert.deepEqual(a, { x: 87.5, y: 175, w: 187.5, h: 112.5 })
})

test('glideAt: a moment out of range is the nearest end', () => {
  const from = boxesAt(754, STAGE.width, STAGE.gap), to = boxesAt(755, STAGE.width, STAGE.gap)
  assert.deepEqual(glideAt(from, to, -0.1), from)
  assert.equal(glideAt(from, to, 1.2), to)
})

test('the digits change when the boxes are about 0.35 of the way', () => {
  const [{ x }] = glideAt([{ x: 0, y: 0, w: 1, h: 1 }], [{ x: 1, y: 0, w: 1, h: 1 }], SWAP_MS / GLIDE_MS)
  assert.ok(Math.abs(x - 0.35) < 0.02, String(x))
})

test('every digit can be drawn all the way through every glide', () => {
  for (const gap of GAPS) for (const n of everyMinute) {
    const next = (n + 1) % 1440
    for (const along of [0.05, 0.13, 0.14, 0.4, 0.8])
      glideAt(boxesAt(n, STAGE.width, gap), boxesAt(next, STAGE.width, gap), along).forEach((box, i) => {
        for (const m of [n, next]) assert.doesNotMatch(slabPath(digitsAt(m)[i], box, gap), /NaN|undefined|Infinity/)
      })
  }
})

test('sameBoxes: by their values', () => {
  const boxes = boxesAt(754, STAGE.width, STAGE.gap)
  assert.ok(sameBoxes(boxes, boxes.map(b => ({ ...b }))))
  assert.ok(!sameBoxes(boxes, boxesAt(755, STAGE.width, STAGE.gap)))
  for (const side of ['x', 'y', 'w', 'h'] as const)
    assert.ok(!sameBoxes(boxes, boxes.map((b, i) => i === 3 ? { ...b, [side]: b[side] + 1 } : b)), side)
})

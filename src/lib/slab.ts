// The numbers: each is a slab that fills its box, with things only ever cut out of it.
// A cut is a slit, a hole, a square step, a bite or a tuck. No slants. What is cut out never
// changes size with the box: only the slab grows, away from the side each cut is pinned to.
import { STAGE } from '../config/clock.ts'

export interface Box { x: number; y: number; w: number; h: number }

/** The one corner radius. A corner is either this, as a true quarter circle, or square. */
export const CORNER = 48

// The one gap, chosen in Settings, is how thick a cut is: a slit run in from a side, or a hole
// closed at both ends. It is also the space between two digits. It must be a whole number of rows.
const CUT = 72    // how far a slit runs in
const HOLE = 48   // how long a hole is
const STEP = 24   // how far a step goes in
const NOTCH = 48  // how wide the open side is under the 7's bar and the 1's flag
const PIN = 96    // how far a pinned hole's middle is from its side

// The widest each digit still reads, as width over height. Past it the slits turn to stripes,
// and the digits on a leg lose their shape sooner. A 0 reads at any width.
const WIDEST: Record<number, number> = { 0: Infinity, 1: 2.1, 4: 2.4, 7: 2.5 }
const WIDEST_ELSE = 4

// The smallest box each digit still reads in, where it differs from the rest's 120 by 156. 120
// wide is a slit and a corner side by side. The 0, which has no bars, reads lower than the rest;
// 3 and 8 need 192 for the nick at their waist to be full size.
const LEAST_WIDTH: Record<number, number> = { 1: 144, 4: 168, 7: 144 }
const LEAST_HEIGHT: Record<number, number> = { 0: 132, 3: 192, 4: 180, 8: 192 }
// Where three bars and two gaps first make a bar as deep as a corner, less the gaps. The other
// digits have no such bars, or read with a thinner one.
const BARS = 132
const BARRED = [2, 3, 5, 6, 7, 9]
// The 1 needs a flag deeper than its bite, and a thicker gap leaves more room for it: its foot,
// a bar deep, is then shorter.
const FLAGGED = 216

const rows = (v: number) => Math.round(v / STAGE.row) * STAGE.row
const clamp = (least: number, v: number, most: number) => Math.max(least, Math.min(most, v))

/** The smallest box the digit still reads in. */
export function leastSize(digit: number, gap: number): { w: number; h: number } {
  const w = LEAST_WIDTH[digit] ?? 120, h = LEAST_HEIGHT[digit] ?? 156
  if (digit === 1) return { w, h: FLAGGED - gap }
  // The slit in the 4 runs down between its two sides, so a thicker one pushes them apart.
  if (digit === 4) return { w: w + Math.max(0, gap - STAGE.gap), h }
  return { w, h: BARRED.includes(digit) ? Math.max(h, BARS + 2 * gap) : h }
}

/** How far the box is past the flattest the digit reads in: over 1 is too flat. */
export function flatness(digit: number, box: Box): number {
  return box.w / box.h / (WIDEST[digit] ?? WIDEST_ELSE)
}

// A point is square, or 'round', or reached along a curve that bulges ('out') or bites ('in').
type Point = [x: number, y: number, corner?: 'round' | 'out' | 'in']

/**
 * The digit's outline in the box, as path data to be filled evenodd: its holes are inner shapes.
 * The box's y and height must be on the rows, and so must the gap.
 */
export function slabPath(digit: number, { x, y, w, h }: Box, gap: number): string {
  const n = (v: number) => +v.toFixed(2)
  const spot = ([px, py]: Point) => `${n(x + px)} ${n(y + py)}`

  // A closed shape, clockwise. Round corners only give way in a box smaller than leastSize.
  const shape = (points: Point[]) => {
    const at = (i: number) => points[(i + points.length) % points.length]
    const apart = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])
    const toward = (a: Point, b: Point, by: number): Point => {
      const t = by / (apart(a, b) || 1)
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    const room = (a: Point, b: Point) => apart(a, b) / (b[2] === 'round' ? 2 : 1)
    return points.map((p, i) => {
      const before = at(i - 1), after = at(i + 1)
      if (p[2] === 'out' || p[2] === 'in') return `A${CORNER} ${CORNER} 0 0 ${p[2] === 'out' ? 1 : 0} ${spot(p)}`
      const go = i ? 'L' : 'M'
      if (p[2] !== 'round') return go + spot(p)
      const r = n(Math.min(CORNER, room(p, before), room(p, after)))
      const bulges = (p[0] - before[0]) * (after[1] - p[1]) - (p[1] - before[1]) * (after[0] - p[0]) > 0
      return `${go}${spot(toward(p, before, r))}A${r} ${r} 0 0 ${bulges ? 1 : 0} ${spot(toward(p, after, r))}`
    }).join('') + 'Z'
  }
  const slab: Point[] = [[0, 0, 'round'], [w, 0, 'round'], [w, h, 'round'], [0, h, 'round']]

  // Three bars and two gaps, the same for every digit: a to b, and c to e
  const a = rows((h - 2 * gap) / 3), b = a + gap, e = h - a, c = e - gap

  // Slits open to one side, as the corners met going round clockwise
  const fromRight = (top: number, bottom: number): Point[] =>
    [[w, top], [w - CUT, top], [w - CUT, bottom], [w, bottom, 'round']]
  const fromLeft = (top: number, bottom: number): Point[] =>
    [[0, bottom, 'round'], [CUT, bottom], [CUT, top], [0, top]]

  // A tuck: a curve that stops short of its full quarter, so it meets the flat bar or the other
  // curve in a clean point and never thins to a hair.
  const tuck = (drop: number) => CORNER - Math.sqrt(CORNER ** 2 - drop ** 2)
  const middle = h / 2
  const lobe = clamp(0, middle - CORNER, CORNER * 0.9), nick = tuck(lobe)
  const waistRight: Point[] = [[w, middle - lobe], [w - nick, middle, 'out'], [w, middle + lobe, 'out']]
  const waistLeft: Point[] = [[0, middle + lobe], [nick, middle, 'out'], [0, middle - lobe, 'out']]

  // Holes, with their top at `t` and their middle at `across`. With no gap there are none.
  const hole = (wide: number, high: number, t: number, across: number) => {
    if (gap === 0) return ''
    const l = across - wide / 2
    return shape([[l, t], [l + wide, t], [l + wide, t + high], [l, t + high]])
  }
  const flat = (t: number, across = w / 2) => hole(HOLE, gap, t, across)
  // Where a hole this high starts, half way between top and bottom or half a row above it: on a
  // row, so that the rising colour never stops part of the way through one
  const halfWay = (high: number, top: number, bottom: number) =>
    Math.floor((top + bottom - high) / 2 / STAGE.row) * STAGE.row
  const upright = (top: number, bottom: number, across = w / 2) =>
    hole(gap, HOLE, halfWay(HOLE, top, bottom), across)
  const pinned = Math.min(PIN, w / 2)
  const lobeEnd = rows(middle)  // where the 8's lobes end, as its holes see them: a mirrored pair

  const draw: (() => string)[] = [
    // 0
    () => shape(slab) + upright(0, h),
    // 1
    () => {
      // Only shallower than a slit for a moment, as one minute's boxes turn into the next's
      const flag = Math.max(e - CUT, CORNER + STEP)
      return shape([
        [0, CORNER], [CORNER, 0, 'in'], [w - STEP, 0], [w - STEP, e], [w, e], [w, h], [0, h],
        [0, e], [NOTCH, e], [NOTCH, flag], [0, flag],
      ])
    },
    // 2
    () => shape([
      [0, 0], [w, 0, 'round'], [w, c, 'round'], [w - CUT, c], [w - CUT, e], [w, e],
      [w, h], [0, h], ...fromLeft(a, b),
    ]),
    // 3
    () => shape([
      [0, 0], [w, 0, 'round'], ...waistRight, [w, h, 'round'], [0, h],
      [0, e], [CUT, e], [CUT, c], [STEP, c], [STEP, b], [CUT, b], [CUT, a], [0, a],
    ]),
    // 4: open at the top
    () => {
      const arm = e - CUT, leg = CUT + gap
      return shape([
        [0, 0], [CUT, 0], [CUT, CUT], [leg, CUT], [leg, 0], [w - STEP, 0], [w - STEP, arm],
        [w, arm], [w, e], [w - STEP, e], [w - STEP, h], [leg, h], [leg, e], [0, e, 'round'],
      ])
    },
    // 5
    () => shape([
      [0, 0], [w, 0], ...fromRight(a, b), [w, h, 'round'], [0, h],
      [0, e], [CUT, e], [CUT, c], [0, c],
    ]),
    // 6: its hole keeps by its slit, as the 9's does
    () => shape([slab[0], slab[1], ...fromRight(a, b), slab[2], slab[3]]) + upright(b, h, w - pinned),
    // 7
    () => {
      const drop = CORNER * 0.9
      return shape([[0, 0], [w, 0], [w, h], [NOTCH, h], [NOTCH, a + drop], [NOTCH + tuck(drop), a, 'out'], [0, a]])
    },
    // 8
    () => shape([slab[0], slab[1], ...waistRight, slab[2], slab[3], ...waistLeft])
      + flat(halfWay(gap, 0, lobeEnd)) + flat(h - halfWay(gap, 0, lobeEnd) - gap),
    // 9
    () => shape([...slab, [0, e], [CUT, e], [CUT, c], [0, c, 'round']]) + flat(halfWay(gap, 0, c), pinned),
  ]
  return draw[digit]()
}

// The numbers: each is a slab that fills its box, with things only ever cut out of it.
// A cut is a slit, a square pocket, a step, a bite or a tuck. No slants.
import { STAGE } from '../config/clock.ts'

export interface Box { x: number; y: number; w: number; h: number }

/** The one corner radius. A corner is either this, as a true quarter circle, or square. */
export const CORNER = 48

const SLIT = 24

// The widest each digit still reads, as width over height. Past it the slits turn to stripes,
// and the digits on a leg lose their shape sooner. A 0 reads at any width.
const WIDEST: Record<number, number> = { 0: Infinity, 1: 2.1, 4: 2.4, 7: 2.5 }
const WIDEST_ELSE = 4

// Taller than the three-bar digits need, to hold a flag deeper than its bite, or two waists.
const TALLER: Record<number, number> = { 1: 3 * CORNER + 36, 3: 3.5 * CORNER, 8: 3.5 * CORNER }

const rows = (v: number) => Math.round(v / STAGE.row) * STAGE.row
const clamp = (least: number, v: number, most: number) => Math.max(least, Math.min(most, v))

/** The smallest box the digit still reads in: room for two corners along every round side. */
export function leastSize(digit: number): { w: number; h: number } {
  return {
    w: Math.max(digit === 4 || digit === 7 ? 144 : 120, 2 * CORNER + 12),
    h: digit === 0 ? 132 : Math.max(156, Math.ceil((TALLER[digit] ?? 3 * CORNER + 12) / STAGE.row) * STAGE.row),
  }
}

/** How far the box is past the flattest the digit reads in: over 1 is too flat. */
export function flatness(digit: number, box: Box): number {
  return box.w / box.h / (WIDEST[digit] ?? WIDEST_ELSE)
}

// A point is square, or 'round', or reached along a curve that bulges ('out') or bites ('in').
type Point = [x: number, y: number, corner?: 'round' | 'out' | 'in']

/**
 * The digit's outline in the box, as path data to be filled evenodd: its holes are inner shapes.
 * The box's y and height must be on the rows.
 */
export function slabPath(digit: number, { x, y, w, h }: Box): string {
  const n = (v: number) => +v.toFixed(2)
  const spot = ([px, py]: Point) => `${n(x + px)} ${n(y + py)}`

  // A closed shape, clockwise. Round corners only give way in a box smaller than leastSize.
  const shape = (points: Point[]) => {
    const at = (i: number) => points[(i + points.length) % points.length]
    const gap = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])
    const toward = (a: Point, b: Point, by: number): Point => {
      const t = by / (gap(a, b) || 1)
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    const room = (a: Point, b: Point) => gap(a, b) / (b[2] === 'round' ? 2 : 1)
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
  const hole = (l: number, t: number, r: number, b: number) => shape([[l, t], [r, t], [r, b], [l, b]])

  // The solid left at the end of a slit
  const stem = clamp(CORNER, w * 0.34, 200)

  // Three bars and two slits: a to b, and c to e
  const bar = rows((h - 2 * SLIT) / 3)
  const a = bar, b = a + SLIT, e = h - bar, c = e - SLIT

  // An eye: a slit closed at both ends, upright in a tall cell and lying down in a wide one
  const upright = (top: number, bottom: number) => bottom - top >= 120 && (bottom - top) / w > 0.8
  const standing = (top: number, bottom: number) => {
    const edge = clamp(36, rows((bottom - top) * 0.27), 96)
    return hole((w - SLIT) / 2, top + edge, (w + SLIT) / 2, bottom - edge)
  }
  const lying = (top: number, bottom: number) => hole(stem, top, w - stem, bottom)

  // Slits open to one side, as the corners met going round clockwise
  const fromRight = (top: number, bottom: number, upper?: 'round', lower?: 'round'): Point[] =>
    [[w, top, upper], [stem, top], [stem, bottom], [w, bottom, lower]]
  const fromLeft = (top: number, bottom: number, lower?: 'round', upper?: 'round'): Point[] =>
    [[0, bottom, lower], [w - stem, bottom], [w - stem, top], [0, top, upper]]

  // A tuck: a curve that stops short of its full quarter, so it meets the flat bar or the other
  // curve in a clean point and never thins to a hair.
  const middle = Math.floor(h / 2 / STAGE.row) * STAGE.row
  const tuck = (v: number) => CORNER - Math.sqrt(CORNER ** 2 - v ** 2)
  const lobe = clamp(0, middle - CORNER, CORNER * 0.9), nick = tuck(lobe)
  const waistRight: Point[] = [[w, middle - lobe], [w - nick, middle, 'out'], [w, middle + lobe, 'out']]
  const waistLeft: Point[] = [[0, middle + lobe], [nick, middle, 'out'], [0, middle - lobe, 'out']]

  const draw: (() => string)[] = [
    // 0
    () => {
      const m = rows(h / 2 - SLIT / 2)
      return shape([[0, 0, 'round'], [w, 0, 'round'], [w, h, 'round'], [0, h, 'round']])
        + (h / w > 0.6 ? standing(0, h) : lying(m, m + SLIT))
    },
    // 1: its leg is half the slab
    () => {
      const leg = (w - SLIT) / 2
      const left = (w - leg) / 2, right = (w + leg) / 2
      return shape([
        [0, CORNER], [CORNER, 0, 'in'], [right, 0], [right, e], [w, e], [w, h], [0, h],
        [0, e], [left, e], [left, b], [0, b],
      ])
    },
    // 2
    () => shape([
      [0, 0], [w, 0, 'round'], ...fromRight(c, e, 'round'),
      [w, h], [0, h], ...fromLeft(a, b, 'round'),
    ]),
    // 3
    () => shape([
      [0, 0], [w, 0, 'round'], ...waistRight, [w, h, 'round'], [0, h],
      [0, e], [w - stem, e], [w - stem, c], [SLIT, c], [SLIT, b], [w - stem, b], [w - stem, a], [0, a],
    ]),
    // 4
    () => {
      const post = (w - 2 * SLIT) / 2, right = w - SLIT, left = right - post
      return shape([
        [0, 0], [post, 0], [post, b], [left, b], [left, 0], [right, 0], [right, b], [w, b],
        [w, e], [right, e], [right, h], [left, h], [left, e], [0, e, 'round'],
      ])
    },
    // 5
    () => shape([
      [0, 0], [w, 0], ...fromRight(a, b, undefined, 'round'), [w, h, 'round'],
      [SLIT, h], [SLIT, e], [w - stem, e], [w - stem, c], [0, c],
    ]),
    // 6
    () => shape([[0, 0, 'round'], [w, 0], ...fromRight(a, b, undefined, 'round'), [w, h, 'round'], [0, h, 'round']])
      + (upright(b, h) ? standing(b, h) : lying(c, e)),
    // 7: crossed, so that it is never a 1. The bar is slimmer than the rest, and stops short of
    // the edge, or the 7 would be the top of a 3
    () => {
      const left = w - Math.max((w - SLIT) / 2, 72), drop = CORNER * 0.9, stub = left * 0.62
      const deep = clamp(24, rows(bar * 0.6), 96)
      const top = Math.max(a + CORNER, rows(a + (h - a - deep) * 0.45)), low = top + deep
      return shape([
        [0, 0], [w, 0], [w, h], [left, h], [left, low], [left - stub, low], [left - stub, top], [left, top],
        [left, a + drop], [left + tuck(drop), a, 'out'], [0, a],
      ])
    },
    // 8
    () => shape([[0, 0, 'round'], [w, 0, 'round'], ...waistRight, [w, h, 'round'], [0, h, 'round'], ...waistLeft])
      + (upright(0, middle) ? standing(0, middle) + standing(middle, h) : lying(a, b) + lying(c, e)),
    // 9
    () => shape([[0, 0, 'round'], [w, 0, 'round'], [w, h, 'round'], [0, h], ...fromLeft(c, e, undefined, 'round')])
      + (upright(0, c) ? standing(0, c) : lying(a, b)),
  ]
  return draw[digit]()
}

// Where the four numbers go each minute. A digit is named by its place in the time.
import { STAGE } from '../config/clock.ts'
import { random } from './random.ts'
import { flatness, leastSize, type Box } from './slab.ts'

// A digit, or a group of them: beside one another, or one above another.
type Stack = number | { across: boolean; of: Stack[]; even?: boolean }
const beside = (...of: Stack[]) => ({ across: true, of })
const above = (...of: Stack[]) => ({ across: false, of })

// Two rules keep a stack readable. No line across the screen meets more than two digits: three in
// a row read as one number, and the hour is lost. And whoever reads across in rows meets the digits
// in order, so only the last thing in a row may itself be a stack. The one exception is the plain
// two by two whose columns break at different heights.
const STACKS: Stack[] = [
  above(beside(0, 1), beside(2, 3)),
  above(0, beside(1, above(2, 3))),
  { ...beside(above(0, 2), above(1, 3)), even: true },
  above(0, 1, 2, 3),
  above(beside(0, 1), 2, 3),
  beside(0, above(1, 2, 3)),
  above(0, 1, beside(2, 3)),
  above(beside(0, above(1, 2)), 3),
  above(0, beside(1, 2), 3),
]
export const STACK_COUNT = STACKS.length

const WIDTHS = [STAGE.width, STAGE.width - STAGE.bar]
const TRIES = 40  // ways of sharing out the room that each stack gets
const DAY = 24 * 60

/** The time at a minute of the day, 0–1439, as four digits. */
export function digitsAt(minute: number): number[] {
  const hour = Math.floor(minute / 60), past = minute % 60
  return [Math.floor(hour / 10), hour % 10, Math.floor(past / 10), past % 10]
}

/** The least width or height a stack can be drawn in. */
function least(stack: Stack, digits: number[], across: boolean, gap: number): number {
  if (typeof stack === 'number') return leastSize(digits[stack], gap)[across ? 'w' : 'h']
  const parts = stack.of.map(part => least(part, digits, across, gap))
  return stack.across === across
    ? parts.reduce((a, b) => a + b) + gap * (parts.length - 1)
    : Math.max(...parts)
}

/** The four boxes, in the digits' order: the stack laid out with its room shared one way. */
function place(minute: number, stack: Stack, width: number, way: number, gap: number): Box[] {
  const digits = digitsAt(minute)
  const next = random((minute + 7 + way * DAY) * 2654435761)
  const boxes: Box[] = []
  const lay = (part: Stack, { x, y, w, h }: Box) => {
    if (typeof part === 'number') { boxes[part] = { x, y, w, h }; return }
    const { across, of, even } = part
    const mins = of.map(child => least(child, digits, across, gap))
    const spare = (across ? w : h) - mins.reduce((a, b) => a + b) - gap * (of.length - 1)
    // Squared, so that one digit often takes nearly all the spare room.
    const shares = of.map(child =>
      (even ? 0.7 + next() * 0.6 : 0.06 + next() ** 2) * (across && typeof child === 'number' && digits[child] === 1 ? 0.25 : 1))
    const total = shares.reduce((a, b) => a + b)
    const start = across ? x : y
    let at = start, run = 0
    of.forEach((child, i) => {
      run += mins[i] + spare * shares[i] / total
      const stop = start + run + gap * i
      // Every stop downwards is snapped, the last too: the sum of the shares can miss by a hair.
      const size = (across ? stop : Math.round(stop / STAGE.row) * STAGE.row) - at
      lay(child, across ? { x: at, y, w: size, h } : { x, y: at, w, h: size })
      at += size + gap
    })
  }
  const { edge, height } = STAGE
  lay(stack, { x: edge, y: edge, w: width - 2 * edge, h: height - 2 * edge })
  return boxes
}

// The first way of sharing out the room that leaves no digit too flat, with the bar open or
// closed; undefined if the stack has none, or cannot hold these digits at all. Kept for every gap
// asked for: going back to one is then free.
const ways = new Map<number, number | undefined>()
function wayFor(minute: number, k: number, gap: number): number | undefined {
  const key = (gap * DAY + minute) * STACK_COUNT + k
  if (ways.has(key)) return ways.get(key)
  const digits = digitsAt(minute)
  const stack = STACKS[k]
  const fits = least(stack, digits, true, gap) <= Math.min(...WIDTHS) - 2 * STAGE.edge
    && least(stack, digits, false, gap) <= STAGE.height - 2 * STAGE.edge
  const reads = (way: number) => WIDTHS.every(width =>
    place(minute, stack, width, way, gap).every((box, i) => flatness(digits[i], box) <= 1))
  const way = fits ? Array.from({ length: TRIES }, (_, n) => n).find(reads) : undefined
  ways.set(key, way)
  return way
}

/** The first stacks that suit a minute, in the order it is due to try them. */
function suited(minute: number, count: number, gap: number): number[] {
  const from = minute * 5 + Math.floor(minute / 14) * 3
  const found: number[] = []
  for (let i = 0; i < STACK_COUNT && found.length < count; i++) {
    const k = (from + i) % STACK_COUNT
    if (wayFor(minute, k, gap) !== undefined) found.push(k)
  }
  return found
}

// The stacks a minute leaves alone, as a later one cannot do without them: the next one's, if it is
// down to that, and, for the last minute of the day, the first's.
function taken(minute: number, gap: number): number[] {
  const next = lone((minute + 1) % DAY, gap)
  return [...(next === undefined ? [] : [next]), ...(minute === DAY - 1 ? [stackAt(0, gap)] : [])]
}

// The one stack a minute can have, if it is down to one: it suits no other, or suits two and has to
// leave one alone. Thick cuts make runs of these. Only a minute with two looks on to the next.
function lone(minute: number, gap: number): number | undefined {
  const found = suited(minute, 3, gap)
  if (found.length > 2) return undefined
  const not = found.length === 2 ? taken(minute, gap) : []
  const left = found.filter(k => !not.includes(k))
  return left.length === 1 ? left[0] : undefined
}

// The two stacks a minute may end up with.
function options(minute: number, gap: number): number[] {
  const not = taken(minute, gap)
  return suited(minute, 2 + not.length, gap).filter(k => !not.includes(k)).slice(0, 2)
}

const stacks = new Map<number, number>()
/**
 * Which stack a minute has, 0–8: the first it may, but never the one just shown. Nothing here
 * makes sure a minute has one: only the tests over all 1,440 do, at each gap Settings allows, so run
 * them after any change to the stacks, the gaps or the digits' limits.
 */
export function stackAt(minute: number, gap: number): number {
  const key = gap * DAY + minute
  let k = stacks.get(key)
  if (k !== undefined) return k
  const [first, second] = options(minute, gap)
  // The minute before matters only if it could have the same one, so the walk back is short.
  const clash = minute > 0 && options(minute - 1, gap).includes(first) && stackAt(minute - 1, gap) === first
  k = clash ? second : first
  stacks.set(key, k)
  return k
}

/** The digits' boxes at a minute, a gap apart, on a face this wide: the stage's width, less the bar's if open. */
export function boxesAt(minute: number, width: number, gap: number): Box[] {
  const k = stackAt(minute, gap)
  return place(minute, STACKS[k], width, wayFor(minute, k, gap)!, gap)
}

/** Two above two, on the rows and a gap apart: a row that cannot be shared goes to the lower two. */
export function twoByTwo({ x, y, w, h }: Box, gap: number): Box[] {
  const { row } = STAGE
  const width = (w - gap) / 2
  const upper = Math.floor((h - gap) / 2 / row) * row
  return [{ y, h: upper }, { y: y + upper + gap, h: h - gap - upper }]
    .flatMap(tier => [x, x + w - width].map(left => ({ x: left, w: width, ...tier })))
}

/** The boxes part way through a glide, 0–1 of its time: fast at first, then slowing to land. */
export function glideAt(from: Box[], to: Box[], share: number): Box[] {
  if (share >= 1) return to
  const way = 1 - (1 - Math.max(0, share)) ** 3
  const between = (a: number, b: number) => a + (b - a) * way
  return to.map((box, i) => ({
    x: between(from[i].x, box.x), y: between(from[i].y, box.y),
    w: between(from[i].w, box.w), h: between(from[i].h, box.h),
  }))
}

/** Whether two sets of boxes are in the same places. */
export function sameBoxes(a: Box[], b: Box[]): boolean {
  return a.every((box, i) => box.x === b[i].x && box.y === b[i].y && box.w === b[i].w && box.h === b[i].h)
}

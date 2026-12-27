// The colour rising up the face, one row a second.
import { STAGE } from '../config/clock.ts'
import type { Pair } from '../config/colours.ts'
import { pairAt, stillPairAt } from './colours.ts'

export interface Fill {
  below: Pair
  above: Pair
  line: number  // where they meet, from the top of the stage; its height with nothing filled
}

export function minuteOf(at: Date): number {
  return at.getHours() * 60 + at.getMinutes()
}

/** The fill at a moment: the next minute's colours rising over this one's, or one still pair. */
export function fillAt(at: Date, still: boolean): Fill {
  const minute = minuteOf(at)
  if (still) {
    const pair = stillPairAt(minute)
    return { below: pair, above: pair, line: STAGE.height }
  }
  return { below: pairAt(minute + 1), above: pairAt(minute), line: STAGE.height - at.getSeconds() * STAGE.row }
}

// Timers count on another clock than the time of day, and can fire a hair before the second.
const JUST_AFTER_MS = 5

/** How long to wait for the moment just after the next second turns. */
export function msToNextSecond(nowMs: number): number {
  return 1000 - nowMs % 1000 + JUST_AFTER_MS
}

// Hold the podcast, then drag, to move in the episode.

export const HOLD_MS = 400
const TREMBLE = 4  // px a held finger may stray before it is dragging: a still one is never quite still

/** A finger that is down: a press at first, and a hold once it has stayed for HOLD_MS. */
export interface Hold {
  x: number       // where it went down or, once held, where it was then
  y: number
  at: number      // where it is now, sideways
  from: number | null  // the place in the episode when the hold began, in seconds; null until then
  moved: boolean  // sideways, by more than TREMBLE, since the hold began
}

export type HoldEvent =
  | { type: 'down' | 'move'; x: number; y: number }
  | { type: 'long'; from: number }

/** Null once there is nothing to follow: a press that travels past the slop is not a hold. */
export function holdAfter(hold: Hold | null, event: HoldEvent, slop: number): Hold | null {
  if (event.type === 'down') return { x: event.x, y: event.y, at: event.x, from: null, moved: false }
  if (!hold) return null
  if (event.type === 'long') return { ...hold, x: hold.at, from: event.from }
  const strayed = hold.from === null && Math.hypot(event.x - hold.x, event.y - hold.y) > slop
  const moved = hold.moved || (hold.from !== null && Math.abs(event.x - hold.x) > TREMBLE)
  return strayed ? null : { ...hold, at: event.x, moved }
}

/** The place a drag has reached, in seconds: `width` px is the whole episode. */
export function dragTo({ from, dx, width, duration }: {
  from: number; dx: number; width: number; duration: number
}): number {
  return Math.max(0, Math.min(duration, from + dx / width * duration))
}

/** The place a hold has reached: where it began until it moves; null while it is only a press. */
export function placeOf(hold: Hold | null, width: number, duration: number): number | null {
  return hold === null || hold.from === null
    ? null
    : dragTo({ from: hold.from, dx: hold.moved ? hold.at - hold.x : 0, width, duration })
}

/** Where to seek when it is let go: nowhere if it never moved, as a hold to read the time must not rewind. */
export function dropOf(hold: Hold | null, width: number, duration: number): number | null {
  return hold?.moved ? placeOf(hold, width, duration) : null
}

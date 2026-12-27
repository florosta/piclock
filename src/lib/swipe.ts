// Pure decisions for swipes: to go back or to show the side bar, and to reveal on a list row. Offsets are in px, negative
// when the row has slid left; `width` is the width of what the slide reveals.

export type SwipeAxis = 'undecided' | 'horizontal' | 'vertical'

// Until the pointer has travelled past the slop it is still a tap. Past it, the
// gesture is a swipe only when it went more sideways than up or down.
export function swipeAxis(dx: number, dy: number, slop: number): SwipeAxis {
  if (Math.hypot(dx, dy) <= slop) return 'undecided'
  return Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical'
}

// Where the row sits while following the finger: never right of closed, never
// further left than the reveal.
export function swipeOffset(startOffset: number, dx: number, width: number): number {
  return Math.min(0, Math.max(-width, startOffset + dx))
}

// On release the row snaps open once it has slid past half the reveal.
export function snapsOpen(offset: number, width: number): boolean {
  return offset < -width / 2
}

export type Way = 'left' | 'right'

/**
 * Which way a finger that lifts `dx` and `dy` from where it went down has swiped: at least `least`, and
 * further sideways than up or down.
 */
export function swipedWay(dx: number, dy: number, axis: SwipeAxis, least: number): Way | null {
  if (axis !== 'horizontal' || Math.abs(dx) < least || Math.abs(dx) <= Math.abs(dy)) return null
  return dx > 0 ? 'right' : 'left'
}

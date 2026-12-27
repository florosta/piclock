import { NEW_CONTENT_MS } from '../config/screen.ts'

/** Whether a press began before anyone could have meant it for what came up at `shownAt`. */
export function pressedTooSoon(pressedAt: number, shownAt: number) {
  return pressedAt < shownAt + NEW_CONTENT_MS
}

const spent = new WeakSet<Event>()

/** This press has done its work, and is no swipe whatever it goes on to do. */
export function notASwipe(press: Event) { spent.add(press) }

export function maySwipe(press: Event) { return !spent.has(press) }

import { NEW_CONTENT_MS } from '../config/screen.ts'

/** Whether a press began before anyone could have meant it for what came up at `shownAt`. */
export function pressedTooSoon(pressedAt: number, shownAt: number) {
  return pressedAt < shownAt + NEW_CONTENT_MS
}

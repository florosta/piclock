import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { pressedTooSoon } from '../lib/press'

/**
 * For a moment after an element comes up, or `shown` changes, a press in it does nothing: the second
 * tap of a double one must not land on what the first brought up, nor one meant for the podcast on an
 * alarm that has just begun. Counted from when the new content is
 * drawn, so a slow answer from the server is covered. A key's click has no press behind it, and always
 * counts. So does the cross (`data-cross`), which can do no harm.
 */
export function useNewContentShield(shielded: RefObject<HTMLElement | null>, shown = '') {
  const shownAt = useRef(-Infinity)
  useLayoutEffect(() => {
    shownAt.current = performance.now()
  }, [shown])

  // On the element itself: React's handlers, at the root, never hear of the press, while the listeners
  // on the window and the document that watch for any touch already have.
  useEffect(() => {
    const element = shielded.current
    if (!element) return
    let pressedAt = -Infinity
    const ignored = (e: Event) =>
      pressedTooSoon(pressedAt, shownAt.current) && !(e.target as Element).closest('[data-cross]')
    function press(e: PointerEvent) {
      pressedAt = e.timeStamp
      if (ignored(e)) e.stopPropagation()
    }
    function click(e: MouseEvent) {
      if (e.detail !== 0 && ignored(e)) e.stopPropagation()
    }
    element.addEventListener('pointerdown', press, true)
    element.addEventListener('click', click, true)
    return () => {
      element.removeEventListener('pointerdown', press, true)
      element.removeEventListener('click', click, true)
    }
  }, [shielded])
}

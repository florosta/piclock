import { useEffect, useRef } from 'react'
import { swipeAxis, swipedWay, type SwipeAxis, type Way } from '../lib/swipe'
import { toPx } from '../ui/stage'
import { DRAG_SLOP } from '../ui/Touchable'
import { useStable } from './useStable'

const LEAST = 96  // how far a swipe goes, in the stage's units

const spent = new WeakSet<Event>()

/** This press has done its work, and is no swipe whatever it goes on to do. */
export function notASwipe(press: PointerEvent) { spent.add(press) }

/**
 * One finger that goes sideways and lifts. What this returns is the element's onPointerDown; the
 * element needs touch-action pan-y, or the browser takes the touch for itself. Anything in it that
 * is dragged sideways itself (ui/Slider) stops its own press from getting here.
 */
export function useSwipe(onSwipe: (way: Way) => void) {
  const letGo = useRef<(() => void) | null>(null)  // while a finger is down
  useEffect(() => () => letGo.current?.(), [])

  return useStable((e: React.PointerEvent) => {
    letGo.current?.()  // a press whose lift never came
    if (!e.isPrimary || e.button !== 0 || spent.has(e.nativeEvent)) return

    const { pointerId, clientX: x, clientY: y } = e
    let axis: SwipeAxis = 'undecided'
    const move = (e: PointerEvent) => {
      if (e.pointerId === pointerId && axis === 'undecided') axis = swipeAxis(e.clientX - x, e.clientY - y, DRAG_SLOP)
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      letGo.current?.()
      const way = swipedWay(e.clientX - x, axis, toPx(LEAST))
      if (way) onSwipe(way)
    }
    const end = () => letGo.current?.()
    // On the window: the finger may leave the element. Another one down, anywhere, ends it.
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', end)
    window.addEventListener('pointerdown', end, true)
    letGo.current = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('pointerdown', end, true)
      letGo.current = null
    }
  })
}

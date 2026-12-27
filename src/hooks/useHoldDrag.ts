import { useEffect, useMemo, useRef, useState } from 'react'
import { dropOf, HOLD_MS, holdAfter, placeOf, type Hold, type HoldEvent } from '../lib/holdDrag'
import { DRAG_SLOP } from '../ui/Touchable'
import { useStable } from './useStable'

interface Options {
  /** What is held: a drag ends, going nowhere, if it changes. */
  id: string | null
  elapsed: number
  /** 0 if unknown: then it cannot be dragged. */
  duration: number
  /** Once, on release if the finger has moved, with the place in seconds. */
  onDrop: (place: number) => void
}

/**
 * Hold anywhere on an element, then drag: its width is the whole episode. `place` is where the
 * drag has reached, null when not held. `handlers` go on the element, around its Touchables:
 * letting go of a hold taps none of them.
 */
export function useHoldDrag({ id, elapsed, duration, onDrop }: Options) {
  const [place, setPlace] = useState<number | null>(null)
  const letGo = useRef<(() => void) | null>(null)  // while a finger is down
  const wasHold = useRef(false)

  const onPointerDown = useStable((e: React.PointerEvent) => {
    if (letGo.current && !e.isPrimary) return  // a second finger
    letGo.current?.()  // a hold whose lift never came
    wasHold.current = false
    if (!(duration > 0) || e.button !== 0) return

    const { pointerId } = e
    const { width } = e.currentTarget.getBoundingClientRect()
    let hold: Hold | null = null
    const send = (event: HoldEvent) => {
      hold = holdAfter(hold, event, DRAG_SLOP)
      if (hold) setPlace(placeOf(hold, width, duration))
      else letGo.current?.()
    }
    const timer = setTimeout(() => {
      wasHold.current = true
      send({ type: 'long', from: elapsed })
    }, HOLD_MS)
    const move = (e: PointerEvent) => {
      if (e.pointerId === pointerId) send({ type: 'move', x: e.clientX, y: e.clientY })
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      const reached = dropOf(hold, width, duration)
      letGo.current?.()
      if (reached !== null) onDrop(reached)
    }
    const cancel = (e: PointerEvent) => {
      if (e.pointerId === pointerId) letGo.current?.()
    }
    // On the window: the finger may leave the element.
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    letGo.current = () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      letGo.current = null
      setPlace(null)
    }
    send({ type: 'down', x: e.clientX, y: e.clientY })
  })

  useEffect(() => () => letGo.current?.(), [id])

  // A key's click has no pointer behind it, and so a detail of 0.
  const onClickCapture = useStable((e: React.MouseEvent) => {
    if (wasHold.current && e.detail > 0) e.stopPropagation()
  })
  // A long press asks for a menu, and would end the drag.
  const onContextMenu = useStable((e: React.MouseEvent) => e.preventDefault())

  const handlers = useMemo(() => ({ onPointerDown, onClickCapture, onContextMenu }),
    [onPointerDown, onClickCapture, onContextMenu])
  return { place, handlers }
}

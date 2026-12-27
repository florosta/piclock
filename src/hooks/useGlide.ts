import { useEffect, useRef, useState } from 'react'
import { glideAt, sameBoxes } from '../lib/stacks'
import type { Box } from '../lib/slab'

const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The boxes, easing to each new set over `ms` from wherever they are now. The first set is
 * drawn where it is. Renders once a frame while they move, and not at all once they land.
 */
export function useGlide(boxes: Box[], ms: number): Box[] {
  // Kept until the values change, so a new array of the same boxes starts nothing.
  const [target, setTarget] = useState(boxes)
  if (!sameBoxes(target, boxes)) setTarget(boxes)

  const [shown, setShown] = useState(target)
  const current = useRef(target)

  useEffect(() => {
    const from = current.current
    if (from === target) return
    const lasts = prefersReducedMotion() ? 0 : ms
    const start = performance.now()
    let frame = requestAnimationFrame(function move(at) {
      // A frame's time can be from just before the start.
      const spent = Math.max(0, at - start)
      const share = spent >= lasts ? 1 : spent / lasts
      current.current = glideAt(from, target, share)
      setShown(current.current)
      if (share < 1) frame = requestAnimationFrame(move)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, ms])

  return shown
}

/** The value as it was until `ms` ago: for what changes part way through a glide. */
export function useLate<T>(value: T, ms: number): T {
  const [late, setLate] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setLate(value), prefersReducedMotion() ? 0 : ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return late
}

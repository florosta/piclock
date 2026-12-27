import { useEffect, useRef } from 'react'

/** Any of these on the page counts as someone still using it. */
const ACTIVITY = ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const

/**
 * Calls `onIdle` once nobody has touched the screen for `ms`.
 * Any touch anywhere restarts the countdown. `onIdle` is read through a ref,
 * so callers can pass an inline arrow without restarting the timer each render.
 */
export function useIdle(ms: number, onIdle: () => void) {
  const callback = useRef(onIdle)
  callback.current = onIdle

  useEffect(() => {
    let timer = setTimeout(() => callback.current(), ms)

    function reset() {
      clearTimeout(timer)
      timer = setTimeout(() => callback.current(), ms)
    }

    // On the way down to the target, so that nothing there can keep it from being seen.
    ACTIVITY.forEach(type => document.addEventListener(type, reset, { passive: true, capture: true }))
    return () => {
      clearTimeout(timer)
      ACTIVITY.forEach(type => document.removeEventListener(type, reset, { capture: true }))
    }
  }, [ms])
}

import { useEffect } from 'react'
import { listen } from '../lib/listen'
import { useStable } from './useStable'

/**
 * Calls `onIdle` once nobody has touched the screen for `ms`: any touch anywhere, or a key,
 * restarts the countdown.
 */
export function useIdle(ms: number, onIdle: () => void) {
  const idle = useStable(onIdle)

  useEffect(() => {
    let timer = setTimeout(idle, ms)
    const reset = () => { clearTimeout(timer); timer = setTimeout(idle, ms) }
    // On the way down to the target, so that nothing there can keep it from being seen.
    const stop = listen(document, { pointerdown: reset, pointermove: reset, wheel: reset, keydown: reset },
      { passive: true, capture: true })
    return () => { stop(); clearTimeout(timer) }
  }, [ms, idle])
}

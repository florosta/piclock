import { useCallback, useEffect, useRef } from 'react'

/** The same function every render, running the latest `run`: for a memo'd view's events. */
export function useStable<Args extends unknown[], Result>(run: (...args: Args) => Result): (...args: Args) => Result {
  const latest = useRef(run)
  useEffect(() => { latest.current = run })
  return useCallback((...args: Args) => latest.current(...args), [])
}

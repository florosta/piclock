import { useEffect, useState } from 'react'
import { msToNextSecond } from '../lib/fill'

/**
 * The time, new just after each second turns. Each wait is worked out afresh from the clock,
 * so it never drifts, and is right again within a second of a sleep or a change of the time.
 */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const wait = () => { timer = setTimeout(tick, msToNextSecond(Date.now())) }
    const tick = () => { setNow(new Date()); wait() }
    wait()
    return () => clearTimeout(timer)
  }, [])
  return now
}

/** The time as it was at most `ms` ago, for what need not be drawn each second. */
export function useNowEvery(ms: number): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

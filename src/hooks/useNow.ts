import { useEffect, useState } from 'react'
import { msToNextSecond } from '../lib/fill'

// One timer for all who watch, so that the clock's line and the panels' rise in the same frame.
const watchers = new Set<(now: Date) => void>()
let timer: ReturnType<typeof setTimeout>

function wait() { timer = setTimeout(tick, msToNextSecond(Date.now())) }

function tick() {
  const now = new Date()
  watchers.forEach(tell => tell(now))
  wait()
}

function watch(tell: (now: Date) => void) {
  watchers.add(tell)
  if (watchers.size === 1) wait()
  return () => {
    watchers.delete(tell)
    if (watchers.size === 0) clearTimeout(timer)
  }
}

/**
 * The time, new just after each second turns. Each wait is worked out afresh from the clock,
 * so it never drifts, and is right again within a second of a sleep or a change of the time.
 */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => watch(setNow), [])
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

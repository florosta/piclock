import { useEffect, useState } from 'react'
import { SLIDE_MS } from '../config/clock'
import { panelAfter, type Panel } from '../lib/sideBar'
import { useStable } from './useStable'

/** Which panel is open. `onOpen` is told of each that opens, by its key or in another's place. */
export function usePanel(onOpen: (panel: Panel) => void) {
  // `visit` goes up with each opening, so that none begins where the last was left.
  const [{ open, drawn, visit }, setPanel] = useState<{
    open: Panel | null
    drawn: Panel | null  // a closed one is still drawn while it slides away
    visit: number
  }>({ open: null, drawn: null, visit: 0 })

  const gone = open === null && drawn !== null
  useEffect(() => {
    if (!gone) return
    const timer = setTimeout(() => setPanel(at => ({ ...at, drawn: null })), 2 * SLIDE_MS)
    return () => clearTimeout(timer)
  }, [gone])

  const close = useStable(() => setPanel(at => ({ ...at, open: null })))
  const press = useStable((key: Panel) => {
    const next = panelAfter(open, key)
    if (next === null) return close()
    setPanel({ open: next, drawn: next, visit: visit + 1 })
    onOpen(next)
  })

  return { open, drawn, visit, press, close }
}

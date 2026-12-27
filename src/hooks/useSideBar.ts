import { useEffect, useReducer, useState } from 'react'
import { BAR_CLOSE_MS } from '../config/clock'
import { barAfter, barCloses, barOpen } from '../lib/sideBar'
import type { Way } from '../lib/swipe'

const SHUT = { opened: false, playing: false, panel: false, fingers: 0 }

export function useSideBar({ playing, panel, still, asleep }: {
  playing: boolean
  /** One is open. */
  panel: boolean
  still: boolean
  asleep: boolean
}) {
  const [bar, send] = useReducer(barAfter, SHUT)

  if (bar.playing !== playing) send(playing ? 'play' : 'stop')
  if (bar.panel !== panel) send(panel ? 'panel' : 'panelGone')

  const [wasAsleep, setWasAsleep] = useState(asleep)
  if (wasAsleep !== asleep) {
    setWasAsleep(asleep)
    if (!asleep) send('wake')
  }

  // On the way down to the target, whatever is done with it there.
  useEffect(() => {
    const down = (e: PointerEvent) => send(e.isPrimary ? 'down' : 'join')
    const up = () => send('up')
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('pointerup', up, true)
    document.addEventListener('pointercancel', up, true)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('pointerup', up, true)
      document.removeEventListener('pointercancel', up, true)
    }
  }, [])

  const closes = barCloses(bar)
  useEffect(() => {
    if (!closes) return
    const timer = setTimeout(() => send('idle'), BAR_CLOSE_MS)
    return () => clearTimeout(timer)
  }, [closes])

  return {
    open: barOpen(bar, still),
    tapNumbers: () => send('tap'),
    swipeNumbers: (way: Way) => send(way === 'right' ? 'show' : 'hide'),
  }
}

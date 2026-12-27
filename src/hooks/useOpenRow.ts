import { useEffect, useRef, useState } from 'react'
import { CONFIRM_TIMEOUT_MS } from '../config/library'
import { notASwipe } from '../lib/press'

/** Which row of a list is swiped open (ui/SwipeRow), if any. `list` is what the rows are drawn from. */
export function useOpenRow(list: unknown) {
  // The row swiped open to show its Delete button: at most one at a time. It lives
  // with the list, so leaving that closes the row too.
  const [openId, setOpenId] = useState<string | null>(null)

  // A new list (a refresh, a row gone) closes any open row, rather than leave the
  // same id open over a list that has moved under it.
  const [listShown, setListShown] = useState(list)
  if (list !== listShown) {
    setListShown(list)
    setOpenId(null)
  }

  // Set when a press in the panel closed the open row, so that the click ending that press does
  // nothing else, whatever it landed on. The side bar's keys still work. Cleared as every press
  // begins, by a listener added at mount and so always ahead of the one below that sets it. (A
  // setTimeout(0) from the press would clear it while the finger is still down, before the click.)
  const swallowClick = useRef(false)
  // The press began on the open row: its click closes that row, even if it has closed itself since.
  const pressedOpen = useRef(false)
  useEffect(() => {
    function clear() { swallowClick.current = pressedOpen.current = false }
    function swallow(e: MouseEvent) {
      if (e.detail === 0) clear()  // a key's click: no press behind it
      else if (swallowClick.current) e.stopPropagation()
    }
    window.addEventListener('pointerdown', clear, true)
    window.addEventListener('click', swallow, true)
    return () => {
      window.removeEventListener('pointerdown', clear, true)
      window.removeEventListener('click', swallow, true)
    }
  }, [])

  // An open row closes itself after a while, and on any press that does not land on
  // it: walking away must not leave a one-tap delete behind. Capture phase on the
  // window, so it runs before any control's own handler and wherever the press lands.
  // Keyed on openId, so opening another row restarts the timer.
  useEffect(() => {
    if (openId === null) return
    const timer = setTimeout(() => setOpenId(null), CONFIRM_TIMEOUT_MS)
    function closeUnlessOnOpen(e: PointerEvent) {
      notASwipe(e)  // it only puts the bin away
      const target = e.target as Element
      const on = target.closest?.('[data-swipe]')?.getAttribute('data-swipe')
      if (on === openId) pressedOpen.current = true
      else {
        swallowClick.current = Boolean(target.closest?.('[data-panel]'))
        setOpenId(null)
      }
    }
    window.addEventListener('pointerdown', closeUnlessOnOpen, true)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerdown', closeUnlessOnOpen, true)
    }
  }, [openId])

  /** A row that is told to close stays out of the way of another that has opened since. */
  function setOpen(id: string, open: boolean) {
    setOpenId(current => open ? id : (current === id ? null : current))
  }

  /** What a tap on a row does: an open one closes. */
  function onTap(id: string, act: () => void) {
    if (openId === id || pressedOpen.current) setOpenId(null)
    else act()
  }

  return { openId, setOpen, onTap }
}

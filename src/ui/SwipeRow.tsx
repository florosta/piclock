import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { STAGE } from '../config/clock'
import { CORNER } from '../lib/slab'
import { snapsOpen, swipeAxis, swipeOffset, type SwipeAxis } from '../lib/swipe'
import Icon from './Icon'
import { u } from './stage'
import Touchable, { DRAG_SLOP } from './Touchable'

const BIN = 192
// How much shorter an open row is: by the bin, and a gap beside it.
const REVEAL_WIDTH = u(BIN + STAGE.gap)
const SNAP_MS = 160

/**
 * A row that a swipe left makes shorter, to let something in from the right (here, a bin). What
 * is on the row stays where it is: its frame slides left, and its contents as far right within it.
 * So it is all transforms, and nothing wraps again.
 *
 * Tracked with pointer listeners on the window, like ui/Touchable, so it works
 * whether the panel reports touch or mouse pointers. A press stays a tap until it
 * travels past DRAG_SLOP; it is a swipe only if it went more sideways than vertical,
 * and a vertical drag is left alone for the list to scroll (touch-action: pan-y for
 * touch, Scroller's own drag for a mouse). Past the slop the row's Touchable has
 * already cancelled its tap, so a swipe never selects.
 */
export default function SwipeRow({ id, open, locked, onOpenChange, revealed, children }: {
  id: string
  open: boolean
  /** A delete is in flight: the row cannot be swiped open. */
  locked?: boolean
  onOpenChange: (open: boolean) => void
  revealed: React.ReactNode
  children: React.ReactNode
}) {
  const reveal = useRef<HTMLDivElement>(null)
  const gesture = useRef<{
    pointerId: number; x: number; y: number
    start: number; offset: number; width: number; axis: SwipeAxis
  } | null>(null)
  const [tracking, setTracking] = useState(false)
  // px from closed, once the row follows the finger
  const [dragOffset, setDragOffset] = useState<number | null>(null)
  const dragged = tracking ? dragOffset : null
  // A row that opens or closes during a press (by itself, after a while) lets go of the finger:
  // drifting on, it would open the row again.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    setTracking(false)
  }

  // Open, and done sliding. Only then can what is revealed be pressed: a delete is for good, so it
  // must not land under a finger already on its way down.
  const atRest = open && dragged === null
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!atRest) return
    const timer = setTimeout(() => setSettled(true), SNAP_MS)
    return () => {
      clearTimeout(timer)
      setSettled(false)
    }
  }, [atRest])
  const pressable = atRest && settled
  const pressedWhenPressable = useRef(false)

  /** The press must have begun, as well as ended, on something that could be pressed. */
  function onRevealedClick(e: React.MouseEvent) {
    const fromKeyboard = e.detail === 0
    if (!pressable || !(fromKeyboard || pressedWhenPressable.current)) e.stopPropagation()
  }

  const changeOpen = useRef(onOpenChange)
  useEffect(() => { changeOpen.current = onOpenChange })

  function onPointerDown(e: React.PointerEvent) {
    pressedWhenPressable.current = pressable
    const width = reveal.current?.offsetWidth ?? 0
    if (locked || !width) return
    const start = open ? -width : 0
    gesture.current = {
      pointerId: e.pointerId, x: e.clientX, y: e.clientY,
      start, offset: start, width, axis: 'undecided',
    }
    setDragOffset(null)
    setTracking(true)
  }

  // In the layout phase, so that a row that has let go hears no more of the finger.
  useLayoutEffect(() => {
    if (!tracking) return

    function move(e: PointerEvent) {
      const g = gesture.current
      if (!g || e.pointerId !== g.pointerId) return
      const dx = e.clientX - g.x
      if (g.axis === 'undecided') g.axis = swipeAxis(dx, e.clientY - g.y, DRAG_SLOP)
      if (g.axis !== 'horizontal') return
      g.offset = swipeOffset(g.start, dx, g.width)
      setDragOffset(g.offset)
    }
    function up(e: PointerEvent) {
      const g = gesture.current
      if (!g || e.pointerId !== g.pointerId) return
      gesture.current = null
      setTracking(false)
      if (g.axis === 'horizontal') changeOpen.current(snapsOpen(g.offset, g.width))
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [tracking])

  const offset = dragged !== null ? `${dragged}px` : open ? `calc(-1 * ${REVEAL_WIDTH})` : '0px'
  const shown = open || dragged !== null
  const snap = `transform ${SNAP_MS}ms ease-out`
  const slide = (transform: string, transition = snap): React.CSSProperties => ({
    transform, transition: dragged !== null ? 'none' : transition,
  })

  return (
    <div data-swipe={id} style={s.swipe} onPointerDown={onPointerDown}>
      <div
        ref={reveal}
        className="slides"
        onClickCapture={onRevealedClick}
        style={{
          ...s.reveal,
          ...slide(`translateX(calc(100% + ${offset}))`, `${snap}, visibility 0s ${shown ? 0 : SNAP_MS}ms`),
          // Hidden once it is out, so that neither a keyboard nor a screen reader finds it.
          visibility: shown ? 'visible' : 'hidden',
          pointerEvents: pressable ? 'auto' : 'none',
        }}
      >
        {revealed}
      </div>
      <div className="slides" style={{ ...s.frame, ...slide(`translateX(${offset})`) }}>
        <div className="slides" style={{ ...s.content, ...slide(`translateX(calc(-1 * ${offset}))`) }}>
          {children}
        </div>
      </div>
    </div>
  )
}

/** The key that deletes, which a swiped row reveals. */
export function Bin({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <Touchable onClick={onClick} disabled={disabled} active style={s.bin} aria-label={label}>
      <Icon name="trash" />
    </Touchable>
  )
}

const s: Record<string, React.CSSProperties> = {
  // Clips the bin on its way in, and the frame's left end on its way out: round, so that the row
  // keeps its corners there. Vertical drags stay with the list; only a sideways one is the row's.
  swipe: {
    position: 'relative', flexShrink: 0,
    overflow: 'hidden', borderRadius: u(CORNER),
    touchAction: 'pan-y',
  },
  // The left padding is the gap that keeps the bin a piece of its own beside the row.
  reveal: {
    position: 'absolute', top: 0, right: 0, bottom: 0,
    width: REVEAL_WIDTH, paddingLeft: u(STAGE.gap),
    display: 'flex',
  },
  // Its right end is the row's.
  frame: { position: 'relative', overflow: 'hidden', borderRadius: u(CORNER) },
  content: { display: 'flex' },
  bin: { flex: 1, fontSize: u(42) },
}

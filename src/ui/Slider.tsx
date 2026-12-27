import { useRef } from 'react'
import type { Limit } from '../config/settings'
import { stepped } from '../lib/settings'
import { filled, slidTo } from '../lib/slider'
import { swipeAxis, type SwipeAxis } from '../lib/swipe'
import Icon from './Icon'
import type { IconName } from './Icon'
import { u } from './stage'
import { piece, s as sheet } from './styles'
import { DRAG_SLOP } from './Touchable'

const STEP_KEYS: Record<string, 1 | -1> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }

/**
 * A whole row that fills with ink. A drag moves the value from where it is, by as much as the
 * finger goes, so touching it changes nothing, wherever the finger lands.
 */
export default function Slider({ icon, label, spoken = label, note, value, shown, limit, onChange }: {
  icon?: IconName
  label: string
  /** For a screen reader, where the label needs its page's title to make sense. */
  spoken?: string
  note?: string
  value: number
  /** The value as it reads on the row. */
  shown: string
  limit: Limit
  onChange: (value: number) => void
}) {
  const drag = useRef<{ id: number; x: number; y: number; from: number; at: number; axis: SwipeAxis } | null>(null)

  function onPointerDown(e: React.PointerEvent) {
    e.stopPropagation()  // nothing around it may take the drag for its own: not a scroll, nor a swipe back
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)  // the finger may leave the row
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: value, at: value, axis: 'undecided' }
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current
    if (d?.id !== e.pointerId) return
    const dx = e.clientX - d.x
    if (d.axis === 'undecided') d.axis = swipeAxis(dx, e.clientY - d.y, DRAG_SLOP)
    if (d.axis !== 'horizontal') return
    const next = slidTo(d.from, dx, e.currentTarget.clientWidth, limit)
    // Both: the value may have gone back, not saved, or not be drawn yet since the last move.
    if (next === value && next === d.at) return
    d.at = next
    onChange(next)
  }

  // Lifted, cancelled or taken away: all of them end here.
  function onLostPointerCapture(e: React.PointerEvent) {
    if (drag.current?.id === e.pointerId) drag.current = null
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const by = STEP_KEYS[e.key]
    if (!by) return
    e.preventDefault()
    const next = stepped(value, by, limit)
    if (next !== value) onChange(next)
  }

  const words = (quiet: string) => (
    <>
      {icon && <Icon name={icon} size={u(42)} />}
      <span>{label}{note && <span style={{ ...s.note, color: quiet }}>{note}</span>}</span>
      <span style={sheet.lineValue}>{shown}</span>
    </>
  )

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={note ? `${spoken}, ${note}` : spoken}
      aria-valuemin={limit.min}
      aria-valuemax={limit.max}
      aria-valuenow={value}
      aria-valuetext={shown}
      style={s.slider}
      {...{ onPointerDown, onPointerMove, onLostPointerCapture, onKeyDown }}
    >
      <div style={s.face}>{words('var(--quiet)')}</div>
      {/* The same words in the other colour, shown only as far as the ink has come */}
      <div aria-hidden style={{ ...s.face, ...s.full, clipPath: `inset(0 ${(1 - filled(value, limit)) * 100}% 0 0)` }}>
        {words('var(--quiet-on)')}
      </div>
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  slider: { ...piece, ...sheet.line, position: 'relative', touchAction: 'none' },
  face: { ...sheet.line, position: 'absolute', inset: 0 },
  full: { background: 'var(--ink)', color: 'var(--ground)' },
  note: { fontSize: u(28), marginLeft: u(28) },
}

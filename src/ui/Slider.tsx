import { useCallback, useEffect, useRef } from 'react'
import Icon from './Icon'
import type { IconName } from './Icon'
import { s as sheet } from './styles'

/** `ratio` is how full the track is, 0 to 1; `onRatio` gets the same from a touch or drag. */
export default function Slider({ icon, label, percent, ratio, onRatio, children }: {
  icon: IconName
  label: string
  percent: number
  ratio: number
  onRatio: (ratio: number) => void
  children?: React.ReactNode
}) {
  const track = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  const setFromX = useCallback((clientX: number) => {
    const node = track.current
    if (!node) return
    const r = node.getBoundingClientRect()
    onRatio(Math.max(0, Math.min(1, (clientX - r.left) / r.width)))
  }, [onRatio])

  useEffect(() => {
    function move(e: PointerEvent) { if (dragging.current) setFromX(e.clientX) }
    function up() { dragging.current = false }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [setFromX])

  return (
    <div style={s.sliderBlock}>
      <div style={s.sliderHead}>
        <Icon name={icon} />
        <span style={s.sliderValue}>{percent}%</span>
      </div>
      <div style={s.sliderBody}>
        <span style={sheet.label}>{label}</span>
        <div
          ref={track}
          style={s.track}
          onPointerDown={e => { dragging.current = true; setFromX(e.clientX) }}
        >
          <div style={s.trackBase} />
          <div style={{ ...s.trackFill, width: `${Math.max(0, ratio * 100)}%` }} />
        </div>
      </div>
      {children}
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  sliderBlock: {
    padding: 'var(--s-1) var(--s-2)',
    borderRadius: 'var(--r-md)',
    background: 'var(--surface-raised)',
    display: 'flex', alignItems: 'center', gap: 'var(--s-2)',
  },
  // One width whatever the value, so the tracks line up and none moves mid-drag.
  sliderHead: {
    width: '15vw', flexShrink: 0,
    display: 'flex', alignItems: 'center', gap: 'var(--s-2)',
    fontSize: 'var(--t-md)',
  },
  sliderValue: {
    fontSize: 'var(--t-lg)', fontWeight: 200, lineHeight: 1,
    fontVariantNumeric: 'tabular-nums',
  },
  // The label over the track.
  sliderBody: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' },
  track: {
    height: 'var(--tap)',
    display: 'flex', alignItems: 'center',
    position: 'relative',
    touchAction: 'none',
  },
  trackBase: {
    position: 'absolute', inset: 'auto 0', top: '50%',
    transform: 'translateY(-50%)',
    height: '2.4vw',
    background: 'var(--surface-track)',
    borderRadius: '999px',
    pointerEvents: 'none',
  },
  trackFill: {
    position: 'absolute', left: 0, top: '50%',
    transform: 'translateY(-50%)',
    height: '2.4vw',
    background: 'var(--amber-dim)',
    borderRadius: '999px',
    pointerEvents: 'none',
  },
}

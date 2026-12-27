import { memo } from 'react'
import { PALE, SLIDE_MS, STAGE } from '../config/clock'
import type { useHoldDrag } from '../hooks/useHoldDrag'
import { CORNER } from '../lib/slab'
import type { Box } from '../lib/slab'
import { placeText } from '../lib/sideBar'
import Touchable from '../ui/Touchable'

export type BarKey = 'episodes' | 'rewind' | 'play' | 'alarms' | 'house' | 'settings'

// Everything is placed in the stage's units, and on its rows. The podcast is one block, cut across:
// its name, then its two controls. The alarm and the house are a pair of their own, further down.
const { gap: GAP, edge: EDGE } = STAGE
const LEFT = STAGE.width - STAGE.bar
const WIDE = STAGE.bar - EDGE
const HALF = (WIDE - GAP) / 2
const COLUMN = LEFT + HALF + GAP  // the second of the two columns
const NAME: Box = { x: LEFT, y: 72, w: WIDE, h: 276 }
const LOW: Box = { x: LEFT, y: 360, w: WIDE, h: 156 }
const ALARM: Box = { x: LEFT, y: 540, w: HALF, h: 156 }
const HOUSE: Box = { ...ALARM, x: COLUMN }
const PODCAST: Box = { ...NAME, h: LOW.y + LOW.h - NAME.y }
const COG: Box = { x: 1124, y: 0, w: 156, h: 72 }  // its touch: out to the corner of the screen
const INSET = 36  // the name block's text, from its sides

const middle = ({ x, y, w, h }: Box) => ({ cx: x + w / 2, cy: y + h / 2 })

/** A box with only its top or its bottom corners round. */
function halfRound({ x, y, w, h }: Box, side: 'top' | 'bottom'): string {
  const a = side === 'top' ? CORNER : 0, b = CORNER - a
  const arc = (r: number, to: string) => `A${r} ${r} 0 0 1 ${to}`
  return `M${x + a} ${y}H${x + w - a}${arc(a, `${x + w} ${y + a}`)}V${y + h - b}${arc(b, `${x + w - b} ${y + h}`)}`
    + `H${x + b}${arc(b, `${x} ${y + h - b}`)}V${y + a}${arc(a, `${x + a} ${y}`)}Z`
}
const NAME_SHAPE = halfRound(NAME, 'top')
const LOW_SHAPE = halfRound(LOW, 'bottom')

// Drawn like the numbers, in the stage's own units: solid, and on the rows but for the cog.
const MARKS = {
  play: { w: 60, h: 84, d: 'M0 0L72 42L0 84Z' },
  pause: { w: 60, h: 84, d: 'M0 0H24V84H0ZM36 0H60V84H36Z' },
  rewind: { w: 84, h: 60, d: 'M36 0V60L0 30ZM84 0V60L48 30Z' },
  house: { w: 84, h: 60, d: 'M42 0L84 36H72V60H48V36H36V60H12V36H0Z' },
  settings: { w: 36, h: 36, d: 'M15.00 5.87L15.00 0.00L21.00 0.00L21.00 5.87A12.5 12.5 0 0 1 24.46 7.30L28.61 3.15L32.85 7.39L28.70 11.54A12.5 12.5 0 0 1 30.13 15.00L36.00 15.00L36.00 21.00L30.13 21.00A12.5 12.5 0 0 1 28.70 24.46L32.85 28.61L28.61 32.85L24.46 28.70A12.5 12.5 0 0 1 21.00 30.13L21.00 36.00L15.00 36.00L15.00 30.13A12.5 12.5 0 0 1 11.54 28.70L7.39 32.85L3.15 28.61L7.30 24.46A12.5 12.5 0 0 1 5.87 21.00L0.00 21.00L0.00 15.00L5.87 15.00A12.5 12.5 0 0 1 7.30 11.54L3.15 7.39L7.39 3.15L11.54 7.30A12.5 12.5 0 0 1 15.00 5.87ZM18 12A6 6 0 0 0 18 24A6 6 0 0 0 18 12Z' },
}

function Mark({ name, cx, cy }: { name: keyof typeof MARKS; cx: number; cy: number }) {
  const { w, h, d } = MARKS[name]
  return <path transform={`translate(${cx - w / 2} ${cy - h / 2})`} fillRule="evenodd" d={d} />
}

interface FaceProps {
  open: boolean
  /** "Cloudy 8°", or as much of it as is known. */
  weather: string
  date: string
  /** Null with nothing chosen. */
  show: string | null
  title: string
  duration: number
  playing: boolean
  /** How full the controls are, 0 to 1. */
  fill: number
  /** Where a drag has reached, in seconds; null when not held. */
  place: number | null
  alarmTime: string
  /** Only for an alarm over 24 hours off. */
  alarmDay: string | null
}

/** The side bar as it looks, in the --ink and --ground around it. SideBar takes its touches. */
export const SideBarFace = memo(function SideBarFace({
  open, weather, date, show, title, duration, playing, fill, place, alarmTime, alarmDay,
}: FaceProps) {
  const alarm = middle(ALARM), house = middle(HOUSE), low = middle(LOW)
  const full = WIDE * fill
  const controls = place === null && <>
    <Mark name="rewind" cx={LEFT + HALF / 2} cy={low.cy} />
    <Mark name={playing ? 'pause' : 'play'} cx={LEFT + WIDE - HALF / 2} cy={low.cy} />
  </>

  return (
    <div className="side-bar" style={{ ...s.bar, ...slide(open) }}>
      <svg viewBox={`${LEFT} 0 ${STAGE.bar} ${STAGE.height}`} style={s.drawing}>
        <text x={LEFT} y={52} fontSize={28}>{weather}</text>
        <text x={COLUMN} y={52} fontSize={28}>{date}</text>
        <Mark name="settings" cx={1238} cy={42} />

        <path d={NAME_SHAPE} />
        {place !== null && (
          <g fill="var(--ground)">
            <text x={LEFT + INSET} y={168} fontSize={88}>{placeText(place)}</text>
            <text x={LEFT + INSET} y={220} fontSize={28}>{placeText(duration)}</text>
          </g>
        )}

        <Slice from={0} to={full}>
          <path d={LOW_SHAPE} />
          <g fill="var(--ground)">{controls}</g>
        </Slice>
        <Slice from={full} to={WIDE}>
          <path d={LOW_SHAPE} opacity={PALE} />
          <g opacity={show === null ? 0.35 : 1}>{controls}</g>
        </Slice>

        <rect x={ALARM.x} y={ALARM.y} width={ALARM.w} height={ALARM.h} rx={CORNER} />
        <rect x={HOUSE.x} y={HOUSE.y} width={HOUSE.w} height={HOUSE.h} rx={CORNER} />
        <g fill="var(--ground)">
          {alarmDay && <text x={alarm.cx} y={584} fontSize={26} textAnchor="middle">{alarmDay}</text>}
          <text x={alarm.cx} y={636} fontSize={51} textAnchor="middle">{alarmTime}</text>
          <Mark name="house" {...house} />
        </g>
      </svg>

      {/* Not in the drawing, which can neither wrap text nor cut it off. */}
      {place === null && (show === null
        ? <Opens text="Podcasts" size={38} baseline={132} space={18} mark={{ w: 24, h: 16, up: 6 }} />
        : <>
          <Opens text={show} size={24} baseline={122} space={16} mark={{ w: 18, h: 12, up: 3 }} />
          <div style={s.title}>{title}</div>
        </>)}
    </div>
  )
})

/** The part of the controls between two distances from their left. */
function Slice({ from, to, children }: { from: number; to: number; children: React.ReactNode }) {
  if (to <= from) return null
  const x = LEFT + from, width = to - from
  return (
    <svg x={x} y={LOW.y} width={width} height={LOW.h} viewBox={`${x} ${LOW.y} ${width} ${LOW.h}`}>
      {children}
    </svg>
  )
}

/** One line of the name block, with the triangle that says it opens. */
function Opens({ text, size, baseline, space, mark: { w, h, up } }: {
  text: string
  size: number
  baseline: number
  space: number
  mark: { w: number; h: number; up: number }  // up: how far it stands above the baseline
}) {
  return (
    <div style={{ ...s.opens, ...lineAt(baseline, size, size * 1.3), gap: u(space) }}>
      <span style={s.cutOff}>{text}</span>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ ...s.mark, width: u(w), height: u(h), bottom: u(up) }}>
        <path d={`M0 0H${w}L${w / 2} ${h}Z`} fill="currentColor" />
      </svg>
    </div>
  )
}

interface TouchProps {
  open: boolean
  /** The podcast's name for screen readers; null with nothing chosen. */
  podcast: string | null
  playing: boolean
  alarmLabel: string
  /** The same function every render, as are `hold`'s. */
  onPress: (key: BarKey) => void
  /** Around the podcast's three touches. */
  hold: ReturnType<typeof useHoldDrag>['handlers']
  held: boolean
}

/** The side bar's touches, clear, over the drawing of it. */
export const SideBar = memo(function SideBar({
  open, podcast, playing, alarmLabel, onPress, hold, held,
}: TouchProps) {
  const none = podcast === null
  const r = u(CORNER)
  const half = { ...LOW, w: WIDE / 2 }

  return (
    <div className="side-bar" style={{ ...s.bar, ...slide(open) }}>
      {/* So that a tap between two keys is not one on the numbers. */}
      <div style={s.guard} />
      <Area label="Settings" box={COG} corners={`0 0 0 ${r}`} onClick={() => onPress('settings')} />
      <div {...hold} style={{ ...s.podcast, ...(held ? s.held : {}) }}>
        <Area label={none ? 'Podcasts' : `Podcasts, ${podcast}`} box={NAME} within={PODCAST}
          corners={`${r} ${r} 0 0`} onClick={() => onPress('episodes')} />
        <Area label="Back 20 seconds" box={half} within={PODCAST} disabled={none}
          corners={`0 0 0 ${r}`} onClick={() => onPress('rewind')} />
        <Area label={playing ? 'Pause' : 'Play'} box={{ ...half, x: LEFT + WIDE / 2 }} within={PODCAST} disabled={none}
          corners={`0 0 ${r} 0`} onClick={() => onPress('play')} />
      </div>
      <Area label={alarmLabel} box={ALARM} corners={r} onClick={() => onPress('alarms')} />
      <Area label="House" box={HOUSE} corners={r} onClick={() => onPress('house')} />
    </div>
  )
})

function Area({ label, box, within, corners, disabled, onClick }: {
  label: string
  box: Box
  within?: Box
  corners: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <Touchable aria-label={label} onClick={onClick} disabled={disabled} pressStyle={s.pressed}
      style={{ ...s.touch, ...boxAt(box, within), borderRadius: corners }}>
      {null}
    </Touchable>
  )
}

function u(units: number) { return `calc(var(--u) * ${units})` }

/** Where a box is, inside another: the bar unless said. */
function boxAt({ x, y, w, h }: Box, within = { x: LEFT, y: 0 }): React.CSSProperties {
  return { left: u(x - within.x), top: u(y - within.y), width: u(w), height: u(h) }
}

/** Text whose first line stands on `baseline`: Space Grotesk's is 0.346 of its size below a line's middle. */
function lineAt(baseline: number, size: number, height: number): React.CSSProperties {
  return { top: u(baseline - height / 2 - size * 0.346), fontSize: u(size), lineHeight: u(height) }
}

/** Off the stage's right side or on, at the numbers' pace. Closed, it can be neither pressed nor read. */
function slide(open: boolean): React.CSSProperties {
  return {
    transform: open ? 'translateX(0)' : 'translateX(100%)',
    visibility: open ? 'visible' : 'hidden',
    transition: `transform ${SLIDE_MS}ms cubic-bezier(0.215, 0.61, 0.355, 1), visibility 0s ${open ? 0 : SLIDE_MS}ms`,
  }
}

const s: Record<string, React.CSSProperties> = {
  bar: {
    position: 'absolute', top: 0, left: u(LEFT), width: u(STAGE.bar), height: '100%',
    fontWeight: 500, color: 'var(--ground)',
  },
  drawing: { display: 'block', width: '100%', height: '100%', fill: 'var(--ink)' },
  opens: {
    position: 'absolute', left: u(INSET), maxWidth: u(WIDE - 2 * INSET),
    display: 'flex', alignItems: 'baseline',
  },
  mark: { position: 'relative', flexShrink: 0 },
  cutOff: { minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  title: {
    position: 'absolute', left: u(INSET), width: u(WIDE - 2 * INSET), ...lineAt(168, 38, 42),
    display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 4, overflow: 'hidden',
    overflowWrap: 'anywhere',
  },
  guard: { position: 'absolute', inset: `0 0 0 ${u(-GAP)}` },
  // A drag is ours, not a scroll that the browser takes over.
  podcast: { position: 'absolute', ...boxAt(PODCAST), touchAction: 'none' },
  held: { '--press': 'transparent' } as React.CSSProperties,
  touch: { position: 'absolute', background: 'transparent', opacity: 1 },
  pressed: { background: 'var(--press)' },
}

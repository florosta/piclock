import { memo } from 'react'
import { FAINT, PALE, PALE_ON_BLACK, STAGE } from '../config/clock'
import type { useHoldDrag } from '../hooks/useHoldDrag'
import { CORNER } from '../lib/slab'
import type { Box } from '../lib/slab'
import { placeText } from '../lib/sideBar'
import type { Panel } from '../lib/sideBar'
import Mark from '../ui/Mark'
import { slideIn, u } from '../ui/stage'
import Touchable from '../ui/Touchable'

export type BarKey = Panel | 'rewind' | 'play'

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

interface FaceProps {
  open: boolean
  /** In the --ink and --ground around it, the minute's. If not, those are black and white. */
  inColour: boolean
  /** The one beside it, whose key is pale in colour, lit in black and white. */
  panel: Panel | null
  /** The weather, "Cloudy 8°", or as much of it as is known; the time while a panel hides the numbers. */
  corner: string
  date: string
  /** Null with nothing chosen. */
  show: string | null
  title: string
  duration: number
  playing: boolean
  /** How far across the controls are solid, 0 to 1: the place in the episode. */
  fill: number
  /** Where their pale part ends and the fainter one starts, 0 to 1: where playing will stop. */
  paleTo: number
  /** Where a drag has reached, in seconds; null when not held. */
  place: number | null
  alarmTime: string
  /** Only for an alarm over 24 hours off. */
  alarmDay: string | null
}

/**
 * The side bar as it looks. In colour it is the --ink and --ground around it. In black and white it
 * brings its own black, and its blocks are a panel's grey with the open panel's lit. SideBar takes
 * its touches.
 */
export const SideBarFace = memo(function SideBarFace({
  open, inColour, panel, corner, date, show, title, duration, playing, fill, paleTo, place, alarmTime, alarmDay,
}: FaceProps) {
  const alarm = middle(ALARM), house = middle(HOUSE), low = middle(LOW)
  const full = WIDE * fill, paleEnd = WIDE * paleTo
  // In colour the open panel's key goes pale; in black and white it is the one that lights.
  const block = (key: Panel): { opacity?: number; fill?: string } => inColour
    ? { opacity: key === panel ? PALE : 1 }
    : { fill: key === panel ? 'var(--ink)' : 'var(--row)' }
  const onBlock = (key: Panel) => (key === panel) === inColour ? 'var(--ink)' : 'var(--ground)'
  // Past the place in the controls. With nothing chosen none of it is going to play.
  const unheard = inColour ? { opacity: FAINT } : { fill: 'var(--row)' }
  const willPlay = inColour ? { opacity: PALE } : show === null ? unheard : { opacity: PALE_ON_BLACK }
  const controls = place === null && <>
    <Mark name="rewind" cx={LEFT + HALF / 2} cy={low.cy} />
    <Mark name={playing ? 'pause' : 'play'} cx={LEFT + WIDE - HALF / 2} cy={low.cy} />
  </>

  return (
    <div className="slides" style={{ ...s.bar, ...slideIn(open), ...(open || inColour ? {} : s.blackGone), color: onBlock('episodes') }}>
      {/* Part of the bar, so that the two slide as one. */}
      {!inColour && <div style={s.black} />}
      <svg viewBox={`${LEFT} 0 ${STAGE.bar} ${STAGE.height}`} style={s.drawing}>
        <text x={LEFT} y={52} fontSize={28}>{corner}</text>
        <text x={COLUMN} y={52} fontSize={28}>{date}</text>
        <g data-cog><Mark name="settings" cx={1238} cy={42} /></g>

        <path d={NAME_SHAPE} {...block('episodes')} />
        {place !== null && (
          <g fill="currentColor">
            <text x={LEFT + INSET} y={168} fontSize={88}>{placeText(place)}</text>
            <text x={LEFT + INSET} y={220} fontSize={28}>{placeText(duration)}</text>
          </g>
        )}

        <Slice from={0} to={full}>
          <path d={LOW_SHAPE} />
          <g fill="var(--ground)">{controls}</g>
        </Slice>
        <Slice from={full} to={paleEnd}>
          <path d={LOW_SHAPE} {...willPlay} />
        </Slice>
        <Slice from={paleEnd} to={WIDE}>
          <path d={LOW_SHAPE} {...unheard} />
        </Slice>
        {/* Cut only where the solid part ends, so no edge of the fainter one runs through a symbol. */}
        <Slice from={full} to={WIDE}>
          <g opacity={show === null ? 0.35 : 1}>{controls}</g>
        </Slice>

        <rect x={ALARM.x} y={ALARM.y} width={ALARM.w} height={ALARM.h} rx={CORNER} {...block('alarms')} />
        <rect x={HOUSE.x} y={HOUSE.y} width={HOUSE.w} height={HOUSE.h} rx={CORNER} {...block('house')} />
        <g fill={onBlock('alarms')}>
          {alarmDay && <text x={alarm.cx} y={584} fontSize={26} textAnchor="middle">{alarmDay}</text>}
          <text x={alarm.cx} y={636} fontSize={51} textAnchor="middle">{alarmTime}</text>
        </g>
        <g fill={onBlock('house')}><Mark name="house" {...house} /></g>
      </svg>

      {/* Not in the drawing, which can neither wrap text nor cut it off. */}
      {place === null && (show === null
        ? <Opens text="Podcasts" size={38} baseline={132} space={18} mark={{ w: 16, h: 24, up: 2 }} />
        : <>
          <Opens text={show} size={24} baseline={122} space={16} mark={{ w: 12, h: 18, up: 0 }} />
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
        <path d={`M0 0V${h}L${w} ${h / 2}Z`} fill="currentColor" />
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
    <div className="slides" style={{ ...s.bar, ...slideIn(open) }}>
      {/* So that a tap between two keys is not one on the numbers. */}
      <div style={s.guard} />
      {/* The cog has no block: the drawing of it dims (index.css), and no grey is laid over its touch. */}
      <div data-cog-key>
        {/* One corner round, not `piece`'s four: a tap outside a round corner misses, the screen's own too. */}
        <Touchable aria-label="Settings" onClick={() => onPress('settings')}
          style={{ ...s.touch, ...s.cog, ...boxAt(COG), borderRadius: `0 0 0 ${r}` }}>
          {null}
        </Touchable>
      </div>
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

/** Where a box is, inside another: the bar unless said. */
function boxAt({ x, y, w, h }: Box, within = { x: LEFT, y: 0 }): React.CSSProperties {
  return { left: u(x - within.x), top: u(y - within.y), width: u(w), height: u(h) }
}

/** Text whose first line stands on `baseline`: Space Grotesk's is 0.346 of its size below a line's middle. */
function lineAt(baseline: number, size: number, height: number): React.CSSProperties {
  return { top: u(baseline - height / 2 - size * 0.346), fontSize: u(size), lineHeight: u(height) }
}

const s: Record<string, React.CSSProperties> = {
  bar: {
    position: 'absolute', top: 0, left: u(LEFT), width: u(STAGE.bar), height: '100%',
    fontWeight: 500,
  },
  // Positioned, to be drawn over the black, which is.
  drawing: { position: 'relative', display: 'block', width: '100%', height: '100%', fill: 'var(--ink)' },
  black: { position: 'absolute', inset: `0 0 0 ${u(-EDGE)}`, background: 'var(--ground)' },
  // The black reaches further left than the bar does, so it has that much further to go to be gone.
  blackGone: { transform: `translateX(${u(STAGE.bar + EDGE)})` },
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
  guard: { position: 'absolute', inset: `0 0 0 ${u(-EDGE)}` },  // as far as the black reaches
  // A drag is ours, not a scroll that the browser takes over.
  podcast: { position: 'absolute', ...boxAt(PODCAST), touchAction: 'none' },
  held: { '--press': 'transparent' } as React.CSSProperties,
  touch: { position: 'absolute', background: 'transparent', opacity: 1 },
  pressed: { background: 'var(--press)' },
  cog: { '--press': 'transparent' } as React.CSSProperties,
}

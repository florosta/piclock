import { STAGE } from '../config/clock'
import { KEY_STEP } from '../config/colours'
import { useNow } from '../hooks/useNow'
import { darkBehind, pairAt } from '../lib/colours'
import { minuteOf } from '../lib/fill'
import { CORNER } from '../lib/slab'
import { digitsAt, twoByTwo } from '../lib/stacks'
import Mark from '../ui/Mark'
import SlabTime from '../ui/SlabTime'
import Touchable from '../ui/Touchable'

// In the stage's units: a tall key at each side, and the time two by two between them.
const { width, height, edge, gap } = STAGE
const KEY = { y: edge, w: 280, h: height - 2 * edge }
const SNOOZE = { ...KEY, x: edge }
const DISMISS = { ...KEY, x: width - edge - KEY.w }
const APART = 2 * gap  // so that Dismiss, as solid as the numbers, is not read as one
const TIME_X = SNOOZE.x + KEY.w + APART
const BOXES = twoByTwo({ x: TIME_X, y: edge, w: DISMISS.x - APART - TIME_X, h: KEY.h })
const MARK = 72  // the moon and the cross

interface Props {
  snoozeMinutes: number
  onDismiss: () => void
  onSnooze: () => void
}

export default function AlarmFiring({ snoozeMinutes, onDismiss, onSnooze }: Props) {
  // The time now, not the time it was set for: after a snooze, or ringing
  // late, the set time would be read as the time.
  const minute = minuteOf(useNow())
  const digits = digitsAt(minute)
  const [h1, h2, m1, m2] = digits
  // The colours about to rise on the clock, the darker one behind so as not to flood the room.
  const { ground, ink } = darkBehind(pairAt(minute + 1))
  const colours = { '--ink': ink, '--ground': ground } as React.CSSProperties

  return (
    <div style={{ ...s.root, ...colours }}>
      <div style={s.stage}>
        <div role="img" aria-label={`${h1}${h2}:${m1}${m2}`} style={s.time}>
          <SlabTime digits={digits} boxes={BOXES} />
        </div>
        {/* Half awake, in the dark: two targets, far apart, impossible to
            confuse — snooze on the left, dismiss lit on the right. */}
        <Key mark="moon" box={SNOOZE} style={s.snooze} onClick={onSnooze}>
          Snooze {snoozeMinutes}m
        </Key>
        <Key mark="cross" box={DISMISS} style={s.dismiss} onClick={onDismiss}>
          Dismiss
        </Key>
      </div>
    </div>
  )
}

function Key({ mark, box, style, onClick, children }: {
  mark: 'moon' | 'cross'
  box: typeof SNOOZE
  style: React.CSSProperties
  onClick: () => void
  children: React.ReactNode
}) {
  const at = { left: u(box.x), top: u(box.y), width: u(box.w), height: u(box.h) }
  return (
    <Touchable onClick={onClick} style={{ ...s.key, ...at, ...style }} pressStyle={s.pressed}>
      <svg viewBox={`0 0 ${MARK} ${MARK}`} style={s.mark} aria-hidden>
        <Mark name={mark} cx={MARK / 2} cy={MARK / 2} />
      </svg>
      <span style={s.words}>{children}</span>
    </Touchable>
  )
}

function u(units: number) { return `calc(var(--u) * ${units})` }

const s: Record<string, React.CSSProperties> = {
  root: {
    position: 'fixed', inset: 0, zIndex: 20,
    background: 'var(--ground)', color: 'var(--ink)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  stage: { position: 'relative', flexShrink: 0, width: u(width), height: u(height) },
  time: { position: 'absolute', inset: 0 },
  // No transition: on the minute the colours change at once, with the numbers'.
  key: {
    position: 'absolute', borderRadius: u(CORNER), opacity: 1, transition: 'none',
    flexDirection: 'column', gap: u(36),
    fontSize: u(34), fontWeight: 500,
  },
  snooze: { background: `color-mix(in srgb, var(--ground), var(--ink) ${KEY_STEP * 100}%)`, color: 'var(--ink)' },
  dismiss: { background: 'var(--ink)', color: 'var(--ground)' },
  mark: { width: u(MARK), height: u(MARK), fill: 'currentColor' },
  words: { whiteSpace: 'nowrap' },
  // Laid over the key's own colour, so it shows on a dark one and on a light one.
  pressed: { transform: 'scale(0.96)', boxShadow: 'inset 0 0 0 100vmax var(--press)' },
}

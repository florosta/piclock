import { STAGE } from '../config/clock'
import { minuteStepped, timeText, twoDigits } from '../lib/alarms'
import Icon from './Icon'
import { u } from './stage'
import Touchable from './Touchable'

// In the stage's units. `toKeys` is from the digits' feet, `space` on each side of the colon, and
// `apart` between its squares. The small one is on a row, where keys in the row's own grey would not show.
const SIZES = {
  large: { font: 236, key: { width: 144, height: 84 }, keyColour: 'var(--row)', toKeys: 24, space: 62, square: 24, apart: 42 },
  small: { font: 96, key: { width: 72, height: 72 }, keyColour: 'var(--row-key)', toKeys: 16, space: 24, square: 14, apart: 12 },
}
type Size = typeof SIZES[keyof typeof SIZES]

/**
 * An hour and a minute, each with minus and plus close under it, which repeat while held. They are
 * changed apart: the minutes never change the hour. The numbers have no block, as they cannot be pressed.
 */
export default function TimePicker({ label, time, size, onChange }: {
  /** Whose time it is, for a screen reader. */
  label: string
  /** "07:30" */
  time: string
  size: keyof typeof SIZES
  onChange: (time: string) => void
}) {
  const [hour, minute] = time.split(':').map(Number)
  const of = SIZES[size]
  const { font, space, square, apart } = of
  const dot = { width: u(square), height: u(square), background: 'currentColor' }
  return (
    <div style={{ ...s.time, gap: u(space) }}>
      <Column label={`${label}, hours`} value={hour} of={of} onStep={by => onChange(timeText((hour + by + 24) % 24, minute))} />
      {/* It takes no width of its own: the space is on each side of its middle. */}
      <div style={{ ...s.colon, ...digitHigh(font), gap: u(apart), margin: `0 ${u(-square / 2)}` }} aria-hidden>
        <div style={dot} />
        <div style={dot} />
      </div>
      <Column label={`${label}, minutes`} value={minute} of={of} onStep={by => onChange(timeText(hour, minuteStepped(minute, by)))} />
    </div>
  )
}

/** As wide as its two keys. */
function Column({ label, value, of: { font, key: { width, height }, keyColour, toKeys }, onStep }: {
  label: string
  value: number
  of: Size
  onStep: (by: 1 | -1) => void
}) {
  const key = { width: u(width), height: u(height), fontSize: u(42), background: keyColour }
  return (
    <div style={{ ...s.column, gap: u(toKeys), width: u(2 * width + STAGE.gap) }}>
      <div style={{ ...s.number, ...digitHigh(font), fontSize: u(font) }}>{twoDigits(value)}</div>
      <div style={s.keys}>
        <Touchable aria-label={`${label} down`} onClick={() => onStep(-1)} repeat style={key}>
          <Icon name="minus" />
        </Touchable>
        <Touchable aria-label={`${label} up`} onClick={() => onStep(1)} repeat style={key}>
          <Icon name="plus" />
        </Touchable>
      </div>
    </div>
  )
}

/**
 * A box that the digits, 0.7 of their font size high, fill from top to bottom, so that what is under
 * it is measured from their feet.
 */
function digitHigh(font: number): React.CSSProperties {
  const height = u(font * 0.7)
  return { height, lineHeight: height }
}

const s: Record<string, React.CSSProperties> = {
  time: { display: 'flex' },
  column: { flexShrink: 0, display: 'flex', flexDirection: 'column' },
  number: { textAlign: 'center', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' },
  keys: { display: 'flex', gap: u(STAGE.gap) },
  colon: { flexShrink: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' },
}

import { STAGE } from '../config/clock'
import Icon from './Icon'
import { u } from './stage'
import Touchable from './Touchable'

// In the stage's units. `toKeys` is from the digits' feet; `apart` is between the colon's squares.
const SIZES = {
  large: { font: 236, key: { width: 144, height: 84 }, toKeys: 24, square: 24, apart: 42 },
  small: { font: 96, key: { width: 72, height: 72 }, toKeys: 16, square: 14, apart: 12 },
}
type Size = keyof typeof SIZES

/**
 * A number with minus and plus close under it, which repeat while held. As wide as its two keys. The
 * number has no block, as it cannot be pressed.
 */
export default function NumberColumn({ label, value, size, keyColour = 'var(--row)', onUp, onDown }: {
  label: string
  value: string
  size: Size
  /** For keys that are on a row, which would not show in the row's own grey. */
  keyColour?: string
  onUp: () => void
  onDown: () => void
}) {
  const { font, key: { width, height }, toKeys } = SIZES[size]
  const key = { width: u(width), height: u(height), fontSize: u(42), background: keyColour }
  return (
    <div style={{ ...s.column, gap: u(toKeys), width: u(2 * width + STAGE.gap) }}>
      <div style={{ ...s.number, ...digitHigh(size), fontSize: u(font) }}>{value}</div>
      <div style={s.keys}>
        <Touchable aria-label={`${label} down`} onClick={onDown} repeat style={key}>
          <Icon name="minus" />
        </Touchable>
        <Touchable aria-label={`${label} up`} onClick={onUp} repeat style={key}>
          <Icon name="plus" />
        </Touchable>
      </div>
    </div>
  )
}

/** The two squares between an hour and a minute. They take no width of their own: the gap is the row's. */
export function Colon({ size }: { size: Size }) {
  const { square, apart } = SIZES[size]
  const dot = { width: u(square), height: u(square), background: 'currentColor' }
  return (
    <div style={{ ...s.colon, ...digitHigh(size), gap: u(apart), margin: `0 ${u(-square / 2)}` }} aria-hidden>
      <div style={dot} />
      <div style={dot} />
    </div>
  )
}

/**
 * A box that the digits, 0.7 of their font size high, fill from top to bottom, so that what is under
 * it is measured from their feet.
 */
function digitHigh(size: Size): React.CSSProperties {
  const height = u(SIZES[size].font * 0.7)
  return { height, lineHeight: height }
}

const s: Record<string, React.CSSProperties> = {
  column: { flexShrink: 0, display: 'flex', flexDirection: 'column' },
  number: { textAlign: 'center', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' },
  keys: { display: 'flex', gap: u(STAGE.gap) },
  colon: { flexShrink: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' },
}

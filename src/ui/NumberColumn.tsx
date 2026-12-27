import { STAGE } from '../config/clock'
import Icon from './Icon'
import { u } from './stage'
import Touchable from './Touchable'

/**
 * A number between a plus above it and a minus below, each as wide as the column; both repeat while
 * held. The number has no block, as it cannot be pressed.
 */
export default function NumberColumn({ label, value, size = 170, onUp, onDown }: {
  label: string
  value: string
  /** The number's, in the stage's units: smaller for more than two digits. */
  size?: number
  onUp: () => void
  onDown: () => void
}) {
  return (
    <div style={s.column}>
      <Touchable aria-label={`${label} up`} onClick={onUp} repeat style={s.key}>
        <Icon name="plus" />
      </Touchable>
      <div style={{ ...s.number, fontSize: u(size) }}>{value}</div>
      <Touchable aria-label={`${label} down`} onClick={onDown} repeat style={s.key}>
        <Icon name="minus" />
      </Touchable>
    </div>
  )
}

const NUMBER = 204
const s: Record<string, React.CSSProperties> = {
  column: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: u(STAGE.gap) },
  key: { width: '100%', height: u(96), fontSize: u(42) },
  number: {
    height: u(NUMBER), lineHeight: u(NUMBER),
    textAlign: 'center', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
  },
}

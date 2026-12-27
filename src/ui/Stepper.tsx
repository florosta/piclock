import Icon from './Icon'
import Touchable from './Touchable'

/** A value between − and + keys, which repeat while held. */
export default function Stepper({ label, value, onUp, onDown }: {
  label: string
  value: string
  onUp: () => void
  onDown: () => void
}) {
  return (
    <div style={s.unit}>
      <Touchable aria-label={`${label} down`} onClick={onDown} repeat style={s.stepBtn}>
        <Icon name="minus" />
      </Touchable>
      <div style={s.stepValue}>{value}</div>
      <Touchable aria-label={`${label} up`} onClick={onUp} repeat style={s.stepBtn}>
        <Icon name="plus" />
      </Touchable>
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  unit: {
    display: 'flex', alignItems: 'center', gap: 'var(--s-2)',
  },
  stepBtn: {
    width: '8vw', height: '8vw',
    fontSize: 'var(--t-lg)',
  },
  stepValue: {
    fontSize: 'var(--t-xl)', fontWeight: 200, lineHeight: 1,
    fontVariantNumeric: 'tabular-nums',
    minWidth: '11vw', textAlign: 'center',
  },
}

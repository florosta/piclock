import { s as sheet } from './styles'
import Touchable from './Touchable'

/** A whole row that is on, solid, or off. */
export default function Switch({ label, on, onChange }: {
  label: string
  on: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <Touchable active={on} aria-label={label} aria-pressed={on} onClick={() => onChange(!on)} style={sheet.line}>
      <span style={s.label}>{label}</span>
      <span style={sheet.lineValue}>{on ? 'On' : 'Off'}</span>
    </Touchable>
  )
}

const s: Record<string, React.CSSProperties> = {
  label: { textAlign: 'left', textWrap: 'balance' },  // on two lines where the row is half as wide
}

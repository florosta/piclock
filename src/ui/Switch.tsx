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
      <span>{label}</span>
      <span style={sheet.lineValue}>{on ? 'On' : 'Off'}</span>
    </Touchable>
  )
}

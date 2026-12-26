import { useEffect, useState } from 'react'
import { SNOOZE_MINUTES } from '../config/alarms'
import Icon from '../ui/Icon'
import Touchable from '../ui/Touchable'

const pad = (n: number) => String(n).padStart(2, '0')

interface Props {
  onDismiss: () => void
  onSnooze: () => void
}

export default function AlarmFiring({ onDismiss, onSnooze }: Props) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <div style={s.root}>
      <div style={s.icon}><Icon name="alarm" /></div>
      {/* The time now, not the time it was set for: after a snooze, or ringing
          late, the set time would be read as the time. */}
      <div style={s.time}>{pad(now.getHours())}:{pad(now.getMinutes())}</div>

      {/* Half awake, in the dark: two targets, far apart, impossible to
          confuse — snooze on the left, dismiss lit on the right. */}
      <div style={s.btns}>
        <Touchable onClick={onSnooze} style={s.btn}>
          <Icon name="moon" />
          <span>Snooze {SNOOZE_MINUTES}m</span>
        </Touchable>
        <Touchable onClick={onDismiss} active style={s.btn}>
          <Icon name="close" />
          <span>Dismiss</span>
        </Touchable>
      </div>
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  root: {
    position: 'fixed', inset: 0, zIndex: 20,
    background: 'var(--bg)',
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center',
    gap: 'var(--s-3)',
  },
  icon: { fontSize: 'var(--t-lg)', opacity: 'var(--o-secondary)' },
  time: {
    fontFamily: 'var(--font-display)',
    fontSize: 'var(--t-jumbo)', fontWeight: 200,
    letterSpacing: 'var(--track-display)',
    marginRight: 'calc(var(--track-display) * -1)',
    lineHeight: 1,
    color: 'var(--amber)',
    textShadow: '0 0 80px rgba(232,201,122,0.4)',
  },
  btns: { display: 'flex', gap: 'var(--s-5)', marginTop: 'var(--s-4)' },
  btn: {
    gap: 'var(--s-2)',
    fontSize: 'var(--t-md)',
    padding: 'var(--s-3) var(--s-5)',
    letterSpacing: 'var(--track-label)',
  },
}

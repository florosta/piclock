import type { VolumeState } from '../hooks/useVolume'
import { VOLUME_STEP } from '../config/audio'
import { stepVolume } from '../lib/volume'
import Icon from '../ui/Icon'
import Sheet from '../ui/Sheet'
import Touchable from '../ui/Touchable'

interface Props {
  volume: VolumeState
  onClose: () => void
}

// Two big steppers either side of the level, rather than a slider: a finger
// lands on a key every time, and holding one runs the level up or down.
export default function VolumeSheet({ volume, onClose }: Props) {
  const muted = volume.value === 0
  return (
    <Sheet title="Volume" onClose={onClose}>
      <div style={s.body}>
        <Touchable
          style={s.stepper}
          onClick={() => volume.set(stepVolume(volume.value, -VOLUME_STEP))}
          disabled={muted}
          repeat
          aria-label="Volume down"
        >
          <Icon name="minus" />
        </Touchable>

        <div style={s.readout}>
          <div style={s.level}>
            <Icon name={muted ? 'volumeDown' : 'volumeUp'} />
            <span style={s.value}>{volume.value}%</span>
          </div>
          <div style={s.notes}>
            {muted && <span style={s.note}>muted</span>}
            {!volume.systemVolume && <span style={s.note}>app only</span>}
          </div>
        </div>

        <Touchable
          style={s.stepper}
          onClick={() => volume.set(stepVolume(volume.value, VOLUME_STEP))}
          disabled={volume.value === 100}
          repeat
          aria-label="Volume up"
        >
          <Icon name="plus" />
        </Touchable>
      </div>
    </Sheet>
  )
}

const s: Record<string, React.CSSProperties> = {
  body: {
    display: 'flex', alignItems: 'center', gap: 'var(--s-4)',
    padding: 'var(--s-2) var(--s-4) var(--s-4)',
  },
  // Larger than a clock-face key (about 12vw): the one thing on this sheet.
  stepper: {
    width: '16vw', height: '16vw',
    flexShrink: 0,
    fontSize: 'var(--t-xl)',
  },
  readout: {
    flex: 1, minWidth: 0,
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--s-1)',
  },
  level: {
    display: 'flex', alignItems: 'center', gap: 'var(--s-2)',
    fontSize: 'var(--t-lg)',
  },
  value: {
    fontSize: 'var(--t-xl)', fontWeight: 200, lineHeight: 1,
    fontVariantNumeric: 'tabular-nums',
  },
  // Holds its height when empty, so the level does not jump as notes come and go.
  notes: {
    display: 'flex', gap: 'var(--s-2)',
    minHeight: 'var(--t-sm)',
  },
  note: {
    fontSize: 'var(--t-xs)',
    opacity: 'var(--o-tertiary)',
    letterSpacing: 'var(--track-label)',
    textTransform: 'uppercase',
  },
}

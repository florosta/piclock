import { CLOCK_FACES } from '../config/clockFaces'
import type { ClockFace } from '../config/clockFaces'
import { LIMITS } from '../config/settings'
import type { SettingsState } from '../hooks/useSettings'
import { stepped } from '../lib/settings'
import ClockTime from '../ui/ClockTime'
import Icon from '../ui/Icon'
import type { IconName } from '../ui/Icon'
import Slider from '../ui/Slider'
import Stepper from '../ui/Stepper'
import { s as sheet } from '../ui/styles'
import Touchable from '../ui/Touchable'

// What the clock face tiles show.
const SAMPLE_TIME = new Date(2000, 0, 1, 12, 34)

const COLOURS = [
  { label: 'Amber',      hex: '#e8c97a' },
  { label: 'Red',        hex: '#e87272' },
  { label: 'Green',      hex: '#7ae8a0' },
  { label: 'Blue',       hex: '#7ab8e8' },
  { label: 'White',      hex: '#dde0e4' },
  { label: 'Dark amber', hex: '#b08030' },
  { label: 'Dark red',   hex: '#b04848' },
  { label: 'Dark green', hex: '#48b078' },
  { label: 'Dark blue',  hex: '#4898c8' },
  { label: 'Slate',      hex: '#8090a0' },
]

interface PageProps { settings: SettingsState }

export function DisplayPage({ settings: { values, change, clockFace } }: PageProps) {
  const { nightFrom, nightTo } = values
  return (
    <>
      <ColourPicker accent={values.accentColor} setAccent={accentColor => change({ accentColor })} />
      <div style={s.block}>
        <span style={sheet.label}>{nightFrom === nightTo ? 'Night: off' : 'Night'}</span>
        <div style={s.hours}>
          <span>from</span>
          <HourStepper label="Night from" hour={nightFrom} setHour={hour => change({ nightFrom: hour })} />
          <span>to</span>
          <HourStepper label="Night to" hour={nightTo} setHour={hour => change({ nightTo: hour })} />
        </div>
      </div>
      {/* Last, so that where the screen ends cuts through it and shows there is more. */}
      <FacePicker current={clockFace} setFace={face => change({ clockFace: face.id })} />
      <ToggleRow name="Pulsing colon" on={values.colonPulse} onChange={on => change({ colonPulse: on })} />
    </>
  )
}

export function PodcastsPage({ settings: { values, change } }: PageProps) {
  return (
    <>
      <MinutesRow
        name="Sleep timer"
        value={values.sleepTimerMinutes}
        onStep={by => change({ sleepTimerMinutes: stepped(values.sleepTimerMinutes, by, LIMITS.sleepTimerMinutes) })}
      />
      <ToggleRow name="Speech levelling" on={values.speechLevelling} onChange={on => change({ speechLevelling: on })} />
    </>
  )
}

export function AlarmPage({ settings: { values, change } }: PageProps) {
  const { min, max } = LIMITS.alarmVolume
  return (
    <>
      <Slider
        icon="volumeUp"
        label="Alarm volume"
        percent={values.alarmVolume}
        ratio={(values.alarmVolume - min) / (max - min)}
        onRatio={ratio => change({ alarmVolume: Math.round(min + ratio * (max - min)) })}
      />
      <ToggleRow name="Voice" on={values.alarmVoice} onChange={on => change({ alarmVoice: on })} />
      <MinutesRow
        name="Snooze"
        value={values.snoozeMinutes}
        onStep={by => change({ snoozeMinutes: stepped(values.snoozeMinutes, by, LIMITS.snoozeMinutes) })}
      />
    </>
  )
}

export function SystemPage({ settings, onOpenDesktop }: PageProps & { onOpenDesktop?: () => void }) {
  return (
    <>
      {onOpenDesktop && <ActionRow icon="desktop" name="Desktop" onClick={onOpenDesktop} />}
      <ActionRow icon="power" name="Power off" onClick={settings.shutdown} />
    </>
  )
}

/** A row that does something, or opens a page. */
export function ActionRow({ icon, name, onClick }: { icon: IconName; name: string; onClick: () => void }) {
  return (
    <Touchable style={s.row} onClick={onClick} aria-label={name}>
      <Icon name={icon} />
      <span>{name}</span>
    </Touchable>
  )
}

/** The icon says on or off; the words say what is on. */
function ToggleRow({ name, on, onChange }: { name: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Touchable
      style={{ ...s.row, opacity: on ? 'var(--o-full)' : 'var(--o-secondary)' }}
      onClick={() => onChange(!on)}
      aria-label={`Turn ${name.toLowerCase()} ${on ? 'off' : 'on'}`}
    >
      <Icon name={on ? 'toggleOn' : 'toggleOff'} />
      <span>{name}</span>
    </Touchable>
  )
}

function MinutesRow({ name, value, onStep }: { name: string; value: number; onStep: (by: 1 | -1) => void }) {
  return (
    <div style={s.stepRow}>
      <span>{name}</span>
      <Stepper label={name} value={`${value} min`} onDown={() => onStep(-1)} onUp={() => onStep(1)} />
    </div>
  )
}

/** Goes round midnight. */
function HourStepper({ label, hour, setHour }: { label: string; hour: number; setHour: (hour: number) => void }) {
  return (
    <Stepper
      label={label}
      value={`${String(hour).padStart(2, '0')}:00`}
      onDown={() => setHour((hour + 23) % 24)}
      onUp={() => setHour((hour + 1) % 24)}
    />
  )
}

function ColourPicker({ accent, setAccent }: { accent: string; setAccent: (hex: string) => void }) {
  return (
    <div style={s.block}>
      <span style={sheet.label}>Colour</span>
      <div style={s.swatches}>
        {COLOURS.map(({ label, hex }) => {
          const active = hex.toLowerCase() === accent.toLowerCase()
          return (
            <Touchable
              key={hex}
              style={{ ...s.swatchOuter, background: active ? 'var(--surface-track)' : 'transparent' }}
              onClick={() => setAccent(hex)}
              aria-label={label}
            >
              <div style={{ ...s.swatchInner, background: hex }} />
            </Touchable>
          )
        })}
      </div>
    </div>
  )
}

function FacePicker({ current, setFace }: { current: ClockFace; setFace: (face: ClockFace) => void }) {
  return (
    <div style={s.block}>
      <span style={sheet.label}>Clock face</span>
      <div style={s.faces}>
        {CLOCK_FACES.map(face => (
          <Touchable
            key={face.id}
            style={{ ...s.face, background: face.id === current.id ? 'var(--surface-track)' : 'transparent' }}
            onClick={() => setFace(face)}
            aria-label={face.label}
          >
            <ClockTime face={face} at={SAMPLE_TIME} size="var(--t-lg)" />
          </Touchable>
        ))}
      </div>
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  row: {
    display: 'flex', alignItems: 'center', gap: 'var(--s-2)',
    minHeight: 'var(--tap)',
    padding: '0 var(--s-2)',
    borderRadius: 'var(--r-md)',
    background: 'var(--surface-raised)',
    fontSize: 'var(--t-md)',
    width: '100%',
  },
  stepRow: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: 'var(--s-1) var(--s-2)',
    borderRadius: 'var(--r-md)',
    background: 'var(--surface-raised)',
    fontSize: 'var(--t-md)',
  },
  hours: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    fontSize: 'var(--t-md)',
  },
  block: {
    padding: 'var(--s-1) var(--s-2)',
    borderRadius: 'var(--r-md)',
    background: 'var(--surface-raised)',
    display: 'flex', flexDirection: 'column', gap: 'var(--s-1)',
  },
  swatches: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  },
  faces: {
    display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 'var(--s-1)',
  },
  face: {
    height: 'var(--tap)',
    borderRadius: 'var(--r-md)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  swatchOuter: {
    width: '8vw', height: '8vw',
    borderRadius: '50%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  swatchInner: {
    width: '5.5vw', height: '5.5vw',
    borderRadius: '50%',
    flexShrink: 0,
  },
}

import { useState } from 'react'
import { LIMITS } from '../config/settings'
import type { SettingsState } from '../hooks/useSettings'
import Slider from '../ui/Slider'
import Stepper from '../ui/Stepper'
import { s as sheet } from '../ui/styles'
import Switch from '../ui/Switch'
import Touchable from '../ui/Touchable'

interface PageProps { settings: SettingsState }

export function DisplayPage({ settings: { values, change } }: PageProps) {
  const { nightFrom, nightTo } = values
  return (
    <>
      <HourLine label="Night from" hour={nightFrom} setHour={hour => change({ nightFrom: hour })} />
      <HourLine label="Night to" hour={nightTo} setHour={hour => change({ nightTo: hour })} />
      {nightFrom === nightTo && <div style={{ ...sheet.line, color: 'var(--quiet)' }}>Night off</div>}
    </>
  )
}

export function PodcastsPage({ settings: { values, change } }: PageProps) {
  return (
    <>
      <Slider
        label="Sleep timer"
        value={values.sleepTimerMinutes}
        shown={`${values.sleepTimerMinutes} min`}
        limit={LIMITS.sleepTimerMinutes}
        onChange={sleepTimerMinutes => change({ sleepTimerMinutes })}
      />
      <Switch label="Speech levelling" on={values.speechLevelling} onChange={speechLevelling => change({ speechLevelling })} />
    </>
  )
}

export function AlarmPage({ settings: { values, change } }: PageProps) {
  return (
    <>
      <Slider
        icon="volumeUp"
        label="Volume"
        spoken="Alarm volume"
        value={values.alarmVolume}
        shown={String(values.alarmVolume)}
        limit={LIMITS.alarmVolume}
        onChange={alarmVolume => change({ alarmVolume })}
      />
      <Slider
        label="Snooze"
        value={values.snoozeMinutes}
        shown={`${values.snoozeMinutes} min`}
        limit={LIMITS.snoozeMinutes}
        onChange={snoozeMinutes => change({ snoozeMinutes })}
      />
      <Switch label="Voice" on={values.alarmVoice} onChange={alarmVoice => change({ alarmVoice })} />
    </>
  )
}

export function SystemPage({ settings, onOpenDesktop }: PageProps & { onOpenDesktop?: () => void }) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      {onOpenDesktop && <ActionLine name="Desktop" onClick={onOpenDesktop} />}
      {asking
        ? <div style={sheet.pairs}>
            <ActionLine name="Cancel" onClick={() => setAsking(false)} />
            <ActionLine name="Power off" main onClick={settings.shutdown} />
          </div>
        : <ActionLine name="Power off" onClick={() => setAsking(true)} />}
    </>
  )
}

/** A line that does something, or opens a page. `main` is the answer to what was asked. */
export function ActionLine({ name, main, onClick }: { name: string; main?: boolean; onClick: () => void }) {
  return <Touchable active={main} onClick={onClick} style={sheet.line}>{name}</Touchable>
}

/** Goes round midnight. */
function HourLine({ label, hour, setHour }: { label: string; hour: number; setHour: (hour: number) => void }) {
  return (
    <div style={{ ...sheet.line, justifyContent: 'space-between' }}>
      <span>{label}</span>
      <Stepper
        label={label}
        value={`${String(hour).padStart(2, '0')}:00`}
        onDown={() => setHour((hour + 23) % 24)}
        onUp={() => setHour((hour + 1) % 24)}
      />
    </div>
  )
}

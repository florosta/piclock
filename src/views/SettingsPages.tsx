import { useState } from 'react'
import { LIMITS } from '../config/settings'
import type { SettingsState } from '../hooks/useSettings'
import NumberColumn from '../ui/NumberColumn'
import Slider from '../ui/Slider'
import { u } from '../ui/stage'
import { s as sheet } from '../ui/styles'
import Switch from '../ui/Switch'
import Touchable from '../ui/Touchable'

interface PageProps { settings: SettingsState }

export function DisplayPage({ settings: { values, change } }: PageProps) {
  const { nightFrom, nightTo } = values
  return (
    <>
      <div style={sheet.pairs}>
        <HourColumn label="Night from" hour={nightFrom} setHour={hour => change({ nightFrom: hour })} />
        <HourColumn label="Night to" hour={nightTo} setHour={hour => change({ nightTo: hour })} />
      </div>
      {nightFrom === nightTo && <div style={s.words}>Night off</div>}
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
        // Cancel is where Power off was, so that a double tap there does not switch the clock off.
        ? <>
            <ActionLine name="Cancel" onClick={() => setAsking(false)} />
            <ActionLine name="Power off" main onClick={settings.shutdown} />
          </>
        : <ActionLine name="Power off" onClick={() => setAsking(true)} />}
    </>
  )
}

/** A line that does something, or opens a page. `main` is the answer to what was asked. */
export function ActionLine({ name, main, onClick }: { name: string; main?: boolean; onClick: () => void }) {
  return <Touchable active={main} onClick={onClick} style={sheet.line}>{name}</Touchable>
}

/** Goes round midnight. */
function HourColumn({ label, hour, setHour }: { label: string; hour: number; setHour: (hour: number) => void }) {
  return (
    <div>
      <div style={s.words}>{label}</div>
      <NumberColumn
        label={label}
        value={`${String(hour).padStart(2, '0')}:00`}
        size={132}
        onUp={() => setHour((hour + 1) % 24)}
        onDown={() => setHour((hour + 23) % 24)}
      />
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  words: { fontSize: u(36), lineHeight: u(72), textAlign: 'center', color: 'var(--quiet)' },
}

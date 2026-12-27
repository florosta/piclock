import { useState } from 'react'
import { LIMITS } from '../config/settings'
import type { SettingsState } from '../hooks/useSettings'
import { minuteStepped } from '../lib/alarms'
import NumberColumn, { Colon } from '../ui/NumberColumn'
import Slider from '../ui/Slider'
import { u } from '../ui/stage'
import { piece, s as sheet } from '../ui/styles'
import Switch from '../ui/Switch'
import Touchable from '../ui/Touchable'

interface PageProps { settings: SettingsState }

export function DisplayPage({ settings: { values, change } }: PageProps) {
  const { nightFrom, nightTo, sideBarColour, panelColour } = values
  return (
    <>
      <TimeLine label="Night from" time={nightFrom} setTime={time => change({ nightFrom: time })} />
      <TimeLine label="Night to" time={nightTo} setTime={time => change({ nightTo: time })} />
      <div style={sheet.pairs}>
        <Switch label="Side bar in colour" on={sideBarColour} onChange={sideBarColour => change({ sideBarColour })} />
        <Switch label="Panels in colour" on={panelColour} onChange={panelColour => change({ panelColour })} />
      </div>
      {nightFrom === nightTo && <div style={s.nightOff}>Night off</div>}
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

/** A time on a line, its hours and minutes changed apart: the minutes never change the hour. */
function TimeLine({ label, time, setTime }: { label: string; time: string; setTime: (time: string) => void }) {
  const [hour, minute] = time.split(':').map(Number)
  const stepHour = (by: 1 | -1) => setTime(asTime((hour + by + 24) % 24, minute))
  const stepMinute = (by: 1 | -1) => setTime(asTime(hour, minuteStepped(minute, by)))
  return (
    <div style={{ ...piece, ...sheet.line, ...s.timeLine }} role="group" aria-label={label}>
      <div>{label}</div>
      <div style={s.time}>
        <NumberColumn
          label={`${label}, hour`} value={twoDigits(hour)} size="small" keyColour="var(--row-key)"
          onUp={() => stepHour(1)} onDown={() => stepHour(-1)}
        />
        <Colon size="small" />
        <NumberColumn
          label={`${label}, minutes`} value={twoDigits(minute)} size="small" keyColour="var(--row-key)"
          onUp={() => stepMinute(1)} onDown={() => stepMinute(-1)}
        />
      </div>
    </div>
  )
}

const twoDigits = (n: number) => String(n).padStart(2, '0')
const asTime = (hour: number, minute: number) => `${twoDigits(hour)}:${twoDigits(minute)}`

const s: Record<string, React.CSSProperties> = {
  timeLine: { height: u(204) },
  time: { marginLeft: 'auto', display: 'flex', gap: u(24) },  // on each side of the colon
  nightOff: { padding: `0 ${u(36)}`, fontSize: u(34), color: 'var(--quiet)' },
}

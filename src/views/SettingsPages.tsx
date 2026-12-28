import { useState } from 'react'
import { LIMITS } from '../config/settings'
import type { SettingsState } from '../hooks/useSettings'
import Slider from '../ui/Slider'
import { u } from '../ui/stage'
import { piece, s as sheet } from '../ui/styles'
import Switch from '../ui/Switch'
import TimePicker from '../ui/TimePicker'
import Touchable from '../ui/Touchable'

// By LIMITS.digitGap's steps, from none up.
const CUTS = ['None', 'Thin', 'Medium', 'Thick']

interface PageProps { settings: SettingsState }

export function DisplayPage({ settings: { values, change } }: PageProps) {
  const { nightFrom, nightTo, sideBarColour, panelColour, digitGap } = values
  return (
    <>
      <TimeLine label="Night from" time={nightFrom} setTime={time => change({ nightFrom: time })} />
      <TimeLine label="Night to" time={nightTo} setTime={time => change({ nightTo: time })} />
      <Slider
        label="Cuts"
        spoken="Cuts in the numbers"
        value={digitGap}
        shown={CUTS[digitGap / LIMITS.digitGap.step]}
        limit={LIMITS.digitGap}
        onChange={digitGap => change({ digitGap })}
      />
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

/** A time on a line. */
function TimeLine({ label, time, setTime }: { label: string; time: string; setTime: (time: string) => void }) {
  return (
    <div style={{ ...piece, ...sheet.line, ...s.timeLine }} role="group" aria-label={label}>
      <div style={s.label}>{label}</div>
      <TimePicker label={label} time={time} size="small" onChange={setTime} />
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  timeLine: { height: u(204) },
  label: { flex: 1 },
  nightOff: { ...sheet.status, minHeight: 0, lineHeight: u(33) },
}

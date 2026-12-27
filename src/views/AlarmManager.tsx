import { useState } from 'react'
import { STAGE } from '../config/clock'
import { useOpenRow } from '../hooks/useOpenRow'
import { DAY_NAMES, daysText, minuteStepped, WEEK } from '../lib/alarms'
import type { Alarm } from '../types'
import Icon from '../ui/Icon'
import ListStatus from '../ui/ListStatus'
import NumberColumn, { Colon } from '../ui/NumberColumn'
import Scroller from '../ui/Scroller'
import Sheet from '../ui/Sheet'
import { u } from '../ui/stage'
import { s as sheet } from '../ui/styles'
import SwipeRow, { Bin } from '../ui/SwipeRow'
import Touchable from '../ui/Touchable'

type AlarmData = Omit<Alarm, 'id'>

/** What the form sets. */
type AlarmTimes = Pick<Alarm, 'time' | 'days'>

const NEW_ALARM: AlarmTimes = { time: '07:30', days: [1, 2, 3, 4, 5] }

function pad(n: number) { return String(n).padStart(2, '0') }

interface Props {
  alarms: Alarm[]
  loading: boolean
  onAdd: (data: AlarmData) => void
  onEdit: (id: string, data: AlarmData) => void
  onToggle: (id: string) => void
  onDelete: (id: string) => void
  onClose: () => void
}

/** Two levels in one panel, as the episodes are: the alarms, and the one being set. */
export default function AlarmManager({ alarms, loading, onAdd, onEdit, onToggle, onDelete, onClose }: Props) {
  const [form, setForm] = useState<'new' | Alarm | null>(null)
  const back = () => setForm(null)
  // Its row stays until the server has answered, but slides shut at once: that is new under a finger too.
  const [deletedId, setDeletedId] = useState<string | null>(null)
  const remove = (id: string) => { setDeletedId(id); onDelete(id) }

  if (form === null) {
    return (
      <Sheet title="Alarms" shown={`${alarms.map(a => a.id)} ${deletedId}`} onClose={onClose}>
        <AlarmList alarms={alarms} loading={loading} onNew={() => setForm('new')} onOpen={setForm} onToggle={onToggle} onDelete={remove} />
      </Sheet>
    )
  }
  if (form === 'new') {
    return (
      <Sheet title="New alarm" onBack={back} onClose={onClose}>
        <AlarmForm alarm={NEW_ALARM} onSave={data => { onAdd(data); back() }} />
      </Sheet>
    )
  }
  return (
    <Sheet title="Edit alarm" onBack={back} onClose={onClose}>
      <AlarmForm
        alarm={form}
        onSave={data => { onEdit(form.id, data); back() }}
        onDelete={() => { onDelete(form.id); back() }}
      />
    </Sheet>
  )
}

function AlarmList({ alarms, loading, onNew, onOpen, onToggle, onDelete }: {
  alarms: Alarm[]
  loading: boolean
  onNew: () => void
  onOpen: (alarm: Alarm) => void
  onToggle: (id: string) => void
  onDelete: (id: string) => void
}) {
  const { openId, setOpen, onTap } = useOpenRow(alarms)

  return (
    <Scroller style={sheet.list}>
      <div style={sheet.rows}>
        {alarms.map(alarm => (
          <SwipeRow
            key={alarm.id}
            id={alarm.id}
            open={openId === alarm.id}
            onOpenChange={isOpen => setOpen(alarm.id, isOpen)}
            revealed={
              <Bin
                label={`Delete ${alarm.time}`}
                onClick={() => { setOpen(alarm.id, false); onDelete(alarm.id) }}
              />
            }
          >
            <div style={s.row}>
              <Touchable onClick={() => onTap(alarm.id, () => onOpen(alarm))} style={s.alarm}>
                <span style={{ ...s.time, ...(alarm.enabled ? {} : s.quiet) }}>{alarm.time}</span>
                <span style={{ ...s.days, ...s.quiet }}>{daysText(alarm.days)}</span>
              </Touchable>
              <Touchable
                aria-label={`Alarm ${alarm.time}`}
                aria-pressed={alarm.enabled}
                onClick={() => onTap(alarm.id, () => onToggle(alarm.id))}
                active={alarm.enabled}
                style={s.state}
              >
                {alarm.enabled ? 'On' : 'Off'}
              </Touchable>
            </div>
          </SwipeRow>
        ))}

        {loading
          ? <ListStatus loading error={null} empty="" />
          : (
            <Touchable onClick={onNew} style={{ ...s.alarm, ...s.new }}>
              <Icon name="plus" style={s.plus} />
              New alarm
            </Touchable>
          )}
      </div>
    </Scroller>
  )
}

function AlarmForm({ alarm, onSave, onDelete }: {
  /** What it starts from. */
  alarm: AlarmTimes
  /** Saving an alarm turns it on. */
  onSave: (data: AlarmData) => void
  /** Not for a new one. */
  onDelete?: () => void
}) {
  const [hour, setHour] = useState(() => Number(alarm.time.split(':')[0]))
  const [minute, setMinute] = useState(() => Number(alarm.time.split(':')[1]))
  const [days, setDays] = useState(alarm.days)

  function toggleDay(day: number) {
    setDays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day])
  }

  return (
    <div style={sheet.rows}>
      <div style={s.columns}>
        <NumberColumn
          label="Hours"
          value={pad(hour)}
          size="large"
          onUp={() => setHour(h => (h + 1) % 24)}
          onDown={() => setHour(h => (h + 23) % 24)}
        />
        <Colon size="large" />
        <NumberColumn
          label="Minutes"
          value={pad(minute)}
          size="large"
          onUp={() => setMinute(m => minuteStepped(m, 1))}
          onDown={() => setMinute(m => minuteStepped(m, -1))}
        />
      </div>

      <div style={s.keys}>
        {WEEK.map(day => (
          <Touchable
            key={day}
            aria-label={DAY_NAMES[day]}
            aria-pressed={days.includes(day)}
            onClick={() => toggleDay(day)}
            active={days.includes(day)}
            style={s.day}
          >
            {DAY_NAMES[day].slice(0, 2)}
          </Touchable>
        ))}
        <Touchable
          aria-pressed={days.length === 0}
          onClick={() => setDays([])}
          active={days.length === 0}
          style={{ ...s.day, ...s.once }}
        >
          Once
        </Touchable>
      </div>

      <div style={s.keys}>
        {onDelete && <Touchable onClick={onDelete} style={s.foot}>Delete</Touchable>}
        <Touchable
          onClick={() => onSave({ time: `${pad(hour)}:${pad(minute)}`, days, enabled: true })}
          active
          style={s.foot}
        >
          Save
        </Touchable>
      </div>
    </div>
  )
}

const ROW = 120
const key: React.CSSProperties = { flex: 1, minWidth: 0, fontSize: u(28), fontWeight: 'inherit' }

const s: Record<string, React.CSSProperties> = {
  row: { flex: 1, minWidth: 0, display: 'flex', gap: u(STAGE.gap) },
  alarm: {
    ...key, height: u(ROW),
    justifyContent: 'flex-start', gap: u(30), padding: `0 ${u(36)}`,
    whiteSpace: 'nowrap',
  },
  time: { fontSize: u(60), letterSpacing: '-0.01em', fontVariantNumeric: 'tabular-nums' },
  days: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' },
  quiet: { color: 'var(--quiet)' },
  // As high as an alarm, in a column.
  new: { flex: 'none' },
  // Less the space around the icon's shape, so that it stands under the times.
  plus: { fontSize: u(48), margin: `0 ${u(-6)}` },
  state: { ...key, flex: 'none', width: u(144), height: u(ROW) },

  // The digits' feet are at 310 on the screen, as the night hours' are.
  columns: { height: u(420), paddingTop: u(73), display: 'flex', justifyContent: 'center', gap: u(62) },
  keys: { display: 'flex', gap: u(STAGE.gap) },
  day: { ...key, height: u(84) },
  once: { flex: 1.4 },
  foot: { ...key, height: u(96), fontSize: u(34) },
}

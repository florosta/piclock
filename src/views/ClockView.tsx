import { useMemo, useState } from 'react'
import { GLIDE_MS, SLIDE_MS, STAGE, SWAP_MS } from '../config/clock'
import type { Pair } from '../config/colours'
import { shortValueFor } from '../config/ha'
import type { EntityConfig } from '../config/ha'
import { useGlide, useLate } from '../hooks/useGlide'
import type { HAState } from '../hooks/useHA'
import { useHoldDrag } from '../hooks/useHoldDrag'
import { useNow } from '../hooks/useNow'
import { useSideBar } from '../hooks/useSideBar'
import { useStable } from '../hooks/useStable'
import type { PlayerState } from '../hooks/usePlayer'
import { fillAt, minuteOf } from '../lib/fill'
import { alarmText, stopFill } from '../lib/sideBar'
import { boxesAt, digitsAt } from '../lib/stacks'
import SlabTime from '../ui/SlabTime'
import Touchable from '../ui/Touchable'
import { SideBar, SideBarFace } from './SideBar'
import type { BarKey } from './SideBar'

const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']

export interface ClockEntity {
  config: EntityConfig
  state: HAState | null
}

interface Props {
  /** After dark the whole face is drawn fainter. The sheets are not: they are for reading. */
  night: boolean
  /** Asleep at night: nothing fills, and there is only the time. */
  still: boolean
  /** Untouched for a while, day or night. */
  asleep: boolean
  player: PlayerState
  /** How long the sleep timer is set to, in seconds. */
  timerLength: number
  /** When the next alarm rings: "07:30", with its day if that is over 24 hours off. */
  nextAlarm: string | null
  /** CLOCK_ENTITIES in config/ha.ts — weather and outdoor temp. */
  clockEntities: ClockEntity[]
  /** Plays, and arms the sleep timer. */
  onPlay: () => void
  onShowPicker: () => void
  onShowAlarms: () => void
  onShowHA: () => void
  onShowSettings: () => void
}

export default function ClockView({
  night, still, asleep, player, timerLength, nextAlarm, clockEntities,
  onPlay, onShowPicker, onShowAlarms, onShowHA, onShowSettings,
}: Props) {
  const { currentEpisode, playing, elapsed, sleepTimer, stop, skip, seekTo, cancelSleepTimer } = player
  const now = useNow()
  const { open, tapNumbers } = useSideBar({ playing, still, asleep })
  const duration = currentEpisode?.duration ?? 0
  const { place, handlers } = useHoldDrag({
    id: currentEpisode?.id ?? null, elapsed, duration, onDrop: to => seekTo(to / duration),
  })

  // Pressing play always arms the sleep timer — intentional bedtime UX.
  function togglePlay() {
    if (playing) { stop(); cancelSleepTimer() }
    else onPlay()
  }

  const actions: Record<BarKey, () => void> = {
    episodes: onShowPicker,
    rewind: () => skip(-20),
    play: togglePlay,
    alarms: onShowAlarms,
    house: onShowHA,
    settings: onShowSettings,
  }
  const press = useStable((key: BarKey) => actions[key]())

  const alarm = alarmText(nextAlarm)
  const weather = clockEntities
    .map(({ config, state }) => shortValueFor(config, state?.state ?? ''))
    .filter(Boolean).join(' ')
  // In whole seconds: the place comes in several times a second, and the bar is drawn for each change.
  const toStop = stopFill({ playing, sleepTimer, timerLength, elapsed: Math.floor(elapsed), duration })
  const fill = !currentEpisode ? 0 : place === null ? toStop : place / duration

  return (
    <div style={s.root}>
      <div style={{ ...s.stage, ...(night ? s.night : {}) }}>
        {/* Under the face, which lets touches through: its press would shrink the numbers. */}
        <Touchable style={s.tapArea} onClick={tapNumbers} aria-label="Controls">
          {null}
        </Touchable>
        <Face now={now} still={still} open={open}>
          <SideBarFace
            open={open}
            weather={weather}
            date={`${DAYS[now.getDay()]} ${now.getDate()}`}
            show={currentEpisode?.podcast.title ?? null}
            title={currentEpisode?.title ?? ''}
            duration={duration}
            playing={playing}
            fill={fill}
            place={place}
            alarmTime={alarm.time}
            alarmDay={alarm.day}
          />
        </Face>
        <SideBar
          open={open}
          podcast={currentEpisode && `${currentEpisode.podcast.title}, ${currentEpisode.title}`}
          playing={playing}
          alarmLabel={alarm.label}
          onPress={press}
          hold={handlers}
          held={place !== null}
        />
      </div>
    </div>
  )
}

/**
 * The time and the side bar over the whole stage, the next minute's colours rising up both. Drawn
 * again on every frame of a glide, so what it is given to draw must be memo'd.
 */
function Face({ now, still, open, children }: {
  now: Date
  still: boolean
  open: boolean
  children: React.ReactNode
}) {
  const minute = minuteOf(now)
  // The numbers make room at the side bar's pace, and move on the minute at their own.
  const [last, setLast] = useState({ minute, open, ms: GLIDE_MS })
  if (last.minute !== minute || last.open !== open)
    setLast({ minute, open, ms: last.open !== open ? SLIDE_MS : GLIDE_MS })
  const width = STAGE.width - (open ? STAGE.bar : 0)
  const boxes = useGlide(useMemo(() => boxesAt(minute, width), [minute, width]), last.ms)
  const digitsMinute = useLate(minute, SWAP_MS)
  const digits = useMemo(() => digitsAt(digitsMinute), [digitsMinute])
  const { above, below, rows } = fillAt(now, still)
  const time = <SlabTime digits={digits} boxes={boxes} />
  const [h1, h2, m1, m2] = digitsAt(minute)

  return (
    <div style={s.face} role="img" aria-label={`${h1}${h2}:${m1}${m2}`}>
      {/* Whole, not clipped at the line: two clipped edges would let the page show between them. */}
      <Layer pair={above}>{time}{children}</Layer>
      {/* With nothing filled it has only the side bar, which has to be there to join in a slide: the
          numbers are then drawn once, as they glide on the minute. */}
      <Layer pair={below} from={STAGE.height - rows * STAGE.row}>{rows > 0 && time}{children}</Layer>
    </div>
  )
}

/** The stage in one pair of colours, from a line down. */
function Layer({ pair, from = 0, children }: { pair: Pair; from?: number; children: React.ReactNode }) {
  const colours = { '--ink': pair.ink, '--ground': pair.ground } as React.CSSProperties
  const clip = from > 0 ? { clipPath: `inset(calc(var(--u) * ${from}) 0 0 0)` } : {}
  return <div style={{ ...s.layer, ...colours, ...clip }}>{children}</div>
}

const s: Record<string, React.CSSProperties> = {
  root: {
    width: '100%', height: '100%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  stage: {
    position: 'relative', overflow: 'hidden', flexShrink: 0,
    width: `calc(var(--u) * ${STAGE.width})`, height: `calc(var(--u) * ${STAGE.height})`,
  },
  // Past the stage's edges, so that shrunk by a press it still reaches them.
  tapArea: { position: 'absolute', inset: '-5%' },
  face: { position: 'absolute', inset: 0, pointerEvents: 'none' },
  layer: { position: 'absolute', inset: 0, background: 'var(--ground)', color: 'var(--ink)' },
  night: { opacity: 'var(--o-night)' },
}

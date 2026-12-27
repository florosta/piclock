import { useMemo, useState } from 'react'
import { BLACK_ROOM, GLIDE_MS, SLIDE_MS, STAGE, SWAP_MS } from '../config/clock'
import type { Pair } from '../config/colours'
import { shortValueFor } from '../config/ha'
import type { EntityConfig } from '../config/ha'
import { useGlide, useLate } from '../hooks/useGlide'
import type { HAState } from '../hooks/useHA'
import { useHoldDrag } from '../hooks/useHoldDrag'
import { useNow } from '../hooks/useNow'
import { useSideBar } from '../hooks/useSideBar'
import { useStable } from '../hooks/useStable'
import { useSwipe } from '../hooks/useSwipe'
import type { PlayerState } from '../hooks/usePlayer'
import { fillAt, minuteOf } from '../lib/fill'
import { alarmText, controlsFill } from '../lib/sideBar'
import type { Panel } from '../lib/sideBar'
import { boxesAt, digitsAt } from '../lib/stacks'
import SlabTime from '../ui/SlabTime'
import { SLIDING, u } from '../ui/stage'
import Touchable from '../ui/Touchable'
import { SideBar, SideBarFace } from './SideBar'
import type { BarKey } from './SideBar'

const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']

// How far a panel pushes the numbers and the side bar: it leaves only the bar, at the left.
const PUSH = STAGE.width - STAGE.bar - STAGE.edge

export interface ClockEntity {
  config: EntityConfig
  state: HAState | null
}

interface Props {
  /** After dark the whole face is drawn fainter. The panels are not: they are for reading. */
  night: boolean
  /** Asleep at night: nothing fills, and there is only the time. */
  still: boolean
  /** Untouched for a while, day or night. */
  asleep: boolean
  /** The one open beside the side bar. */
  panel: Panel | null
  player: PlayerState
  /** When the next alarm, or the snooze, rings: "07:30", with its day if that is over 24 hours off.
   *  Undefined until the alarms are known. */
  nextAlarm: string | null | undefined
  /** The side bar in the minute's colours; black and white if not. */
  sideBarColour: boolean
  /** CLOCK_ENTITIES in config/ha.ts — weather and outdoor temp. */
  clockEntities: ClockEntity[]
  /** Plays, and arms the sleep timer. */
  onPlay: () => void
  /** A panel's key: opens it, or closes it if it is open. */
  onPanel: (key: Panel) => void
}

export default function ClockView({
  night, still, asleep, panel, player, nextAlarm, sideBarColour, clockEntities,
  onPlay, onPanel,
}: Props) {
  const { currentEpisode, playing, elapsed, sleepTimer, stop, skip, seekTo, cancelSleepTimer } = player
  const now = useNow()
  const { open, tapNumbers, swipeNumbers } = useSideBar({ playing, panel: panel !== null, still, asleep })
  const swipe = useSwipe(swipeNumbers)
  const duration = currentEpisode?.duration ?? 0
  const { place, handlers } = useHoldDrag({
    id: currentEpisode?.id ?? null, elapsed, duration, onDrop: to => seekTo(to / duration),
  })

  // Pressing play always arms the sleep timer — intentional bedtime UX.
  function togglePlay() {
    if (playing) { stop(); cancelSleepTimer() }
    else onPlay()
  }

  const press = useStable((key: BarKey) => {
    if (key === 'rewind') skip(-20)
    else if (key === 'play') togglePlay()
    else onPanel(key)
  })

  const alarm = alarmText(nextAlarm)
  const weather = clockEntities
    .map(({ config, state }) => shortValueFor(config, state?.state ?? ''))
    .filter(Boolean).join(' ')
  const [h1, h2, m1, m2] = digitsAt(minuteOf(now))
  // A drag takes the place with it, and so where the timer stops. Otherwise in whole seconds: the
  // place comes in several times a second, and the bar is drawn for each change.
  const { fill, paleTo } = controlsFill({ playing, sleepTimer, elapsed: place ?? Math.floor(elapsed), duration })

  return (
    <div style={s.root}>
      <div style={{ ...s.stage, ...(night ? s.night : {}) }}>
        <div className="slides" style={{ ...s.pushed, transform: `translateX(${panel ? u(-PUSH) : 0})` }}>
          {/* Under the face, which lets touches through: its press would grey the numbers. */}
          <div style={s.tapArea} onPointerDown={swipe}>
            <Touchable style={s.tapArea} onClick={tapNumbers} aria-label="Controls">
              {null}
            </Touchable>
          </div>
          <Face now={now} still={still} open={open} inColour={sideBarColour}>
            <SideBarFace
              open={open}
              inColour={sideBarColour}
              panel={panel}
              corner={panel ? `${h1}${h2}:${m1}${m2}` : weather}
              date={`${DAYS[now.getDay()]} ${now.getDate()}`}
              show={currentEpisode?.podcast.title ?? null}
              title={currentEpisode?.title ?? ''}
              duration={duration}
              playing={playing}
              fill={fill}
              paleTo={paleTo}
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
    </div>
  )
}

/**
 * The time over the whole stage, the next minute's colours rising up it, and the side bar: in the
 * same colours, or over them in black and white. Drawn again on every frame of a glide, so what it
 * is given to draw must be memo'd.
 */
function Face({ now, still, open, inColour, children }: {
  now: Date
  still: boolean
  open: boolean
  /** The side bar is, too: drawn in both colour layers. */
  inColour: boolean
  children: React.ReactNode
}) {
  const minute = minuteOf(now)
  // The numbers make room at the side bar's pace, and move on the minute at their own.
  const [last, setLast] = useState({ minute, open, ms: GLIDE_MS })
  if (last.minute !== minute || last.open !== open)
    setLast({ minute, open, ms: last.open !== open ? SLIDE_MS : GLIDE_MS })
  const width = STAGE.width - (open ? STAGE.bar + (inColour ? 0 : BLACK_ROOM) : 0)
  const boxes = useGlide(useMemo(() => boxesAt(minute, width), [minute, width]), last.ms)
  const digitsMinute = useLate(minute, SWAP_MS)
  const digits = useMemo(() => digitsAt(digitsMinute), [digitsMinute])
  const { above, below, rows } = fillAt(now, still)
  const time = <SlabTime digits={digits} boxes={boxes} />
  const [h1, h2, m1, m2] = digitsAt(minute)

  return (
    <div style={s.face} role="img" aria-label={`${h1}${h2}:${m1}${m2}`}>
      {/* Whole, not clipped at the line: two clipped edges would let the page show between them. */}
      <Layer pair={above}>{time}{inColour && children}</Layer>
      {/* With nothing filled it has only a side bar in colour, which has to be there to join in a
          slide: the numbers are then drawn once, as they glide on the minute. */}
      <Layer pair={below} from={STAGE.height - rows * STAGE.row}>{rows > 0 && time}{inColour && children}</Layer>
      {!inColour && children}
    </div>
  )
}

/** The stage in one pair of colours, from a line down. */
function Layer({ pair, from = 0, children }: { pair: Pair; from?: number; children: React.ReactNode }) {
  const colours = { '--ink': pair.ink, '--ground': pair.ground } as React.CSSProperties
  const clip = from > 0 ? { clipPath: `inset(${u(from)} 0 0 0)` } : {}
  return <div style={{ ...s.layer, ...colours, ...clip }}>{children}</div>
}

const s: Record<string, React.CSSProperties> = {
  root: {
    width: '100%', height: '100%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  stage: {
    position: 'relative', overflow: 'hidden', flexShrink: 0,
    width: u(STAGE.width), height: u(STAGE.height),
  },
  pushed: { position: 'absolute', inset: 0, transition: SLIDING },
  tapArea: { position: 'absolute', inset: 0, touchAction: 'pan-y' },
  face: { position: 'absolute', inset: 0, pointerEvents: 'none' },
  layer: { position: 'absolute', inset: 0, background: 'var(--ground)', color: 'var(--ink)' },
  night: { opacity: 'var(--o-night)' },
}

import { memo, useMemo, useRef, useState } from 'react'
import { GLIDE_MS, STAGE, SWAP_MS } from '../config/clock'
import type { Pair } from '../config/colours'
import { iconFor, valueFor } from '../config/ha'
import type { EntityConfig } from '../config/ha'
import { useGlide, useLate } from '../hooks/useGlide'
import type { HAState } from '../hooks/useHA'
import { useNow } from '../hooks/useNow'
import { useSideBar } from '../hooks/useSideBar'
import type { PlayerState } from '../hooks/usePlayer'
import { fillAt, minuteOf } from '../lib/fill'
import { boxesAt, digitsAt } from '../lib/stacks'
import Icon from '../ui/Icon'
import type { IconName } from '../ui/Icon'
import SlabTime from '../ui/SlabTime'
import Touchable from '../ui/Touchable'

const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

export interface ClockEntity {
  config: EntityConfig
  state: HAState | null
}

interface Props extends ControlsProps {
  /** After dark the whole face is drawn fainter. The sheets are not: they are for reading. */
  night: boolean
  /** Asleep at night: nothing fills, and there is only the time. */
  still: boolean
  /** Untouched for a while, day or night. */
  asleep: boolean
}

interface ControlsProps {
  player: PlayerState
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

export default function ClockView({ night, still, asleep, ...controls }: Props) {
  const bar = useSideBar({ playing: controls.player.playing, still, asleep })

  return (
    <div style={s.root}>
      <div style={{ ...s.stage, ...(night ? s.night : {}) }}>
        {/* Under the face, which lets touches through: its press would shrink the numbers. */}
        <Touchable style={s.tapArea} onClick={bar.tapNumbers} aria-label="Controls">
          {null}
        </Touchable>
        <Face still={still} />
        {bar.open && <Controls {...controls} />}
      </div>
    </div>
  )
}

/** The time over the whole stage, the next minute's colours rising up it. */
const Face = memo(function Face({ still }: { still: boolean }) {
  const now = useNow()
  const minute = minuteOf(now)
  const boxes = useGlide(useMemo(() => boxesAt(minute, STAGE.width), [minute]), GLIDE_MS)
  const digitsMinute = useLate(minute, SWAP_MS)
  const digits = useMemo(() => digitsAt(digitsMinute), [digitsMinute])
  const { above, below, rows } = fillAt(now, still)
  const time = <SlabTime digits={digits} boxes={boxes} />
  const [h1, h2, m1, m2] = digitsAt(minute)

  return (
    <div style={s.face} role="img" aria-label={`${h1}${h2}:${m1}${m2}`}>
      {/* Whole, not clipped at the line: two clipped edges would let the page show between them. */}
      <Layer pair={above}>{time}</Layer>
      {rows > 0 && <Layer pair={below} from={STAGE.height - rows * STAGE.row}>{time}</Layer>}
    </div>
  )
})

/** The stage in one pair of colours, from a line down. */
function Layer({ pair, from = 0, children }: { pair: Pair; from?: number; children: React.ReactNode }) {
  const colours = { '--ink': pair.ink, '--ground': pair.ground } as React.CSSProperties
  const clip = from > 0 ? { clipPath: `inset(calc(var(--u) * ${from}) 0 0 0)` } : {}
  return <div style={{ ...s.layer, ...colours, ...clip }}>{children}</div>
}

/** Everything but the time, over the foot of the stage. The side bar will take its place. */
function Controls({
  player, nextAlarm, clockEntities, onPlay, onShowPicker, onShowAlarms, onShowHA, onShowSettings,
}: ControlsProps) {
  const now = useNow()
  const { currentEpisode, playing, progress, sleepTimer, stop, skip, seekTo, cancelSleepTimer } = player

  const scrubbing = useRef(false)
  const [scrubRatio, setScrubRatio] = useState<number | null>(null)

  function ratioFromPointer(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
  }

  function onScrubDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!currentEpisode) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    scrubbing.current = true
    setScrubRatio(ratioFromPointer(e))
  }

  function onScrubMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!scrubbing.current) return
    setScrubRatio(ratioFromPointer(e))
  }

  function onScrubUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!scrubbing.current) return
    scrubbing.current = false
    const ratio = ratioFromPointer(e)
    setScrubRatio(null)
    seekTo(ratio)
  }

  // Pressing play always arms the sleep timer — intentional bedtime UX.
  // One key plays and pauses, and always shows which it will do; the timer shows
  // on the progress bar, as the stretch still to play.
  function togglePlay() {
    if (playing) { stop(); cancelSleepTimer() }
    else onPlay()
  }

  const position = scrubRatio ?? progress
  // Where the timer will stop it. Holds still while playing: as the position
  // moves on, the time left shrinks by the same amount.
  const stopsAt = sleepTimer !== null && currentEpisode && currentEpisode.duration > 0
    ? Math.min(1, position + sleepTimer / currentEpisode.duration)
    : null
  const barTransition = (property: string) => scrubRatio !== null ? 'none' : `${property} 1s linear`

  return (
    <div style={s.controls}>
      <div style={s.above}>
        {clockEntities.map(({ config, state }) => (
          <span key={config.id} style={s.aboveItem}>
            <Icon name={iconFor(config, state?.state ?? 'unavailable')} />
            {valueFor(config, state?.state ?? 'unavailable', state?.attributes ?? {})}
          </span>
        ))}
        <span style={s.aboveItem}>
          {DAYS[now.getDay()]} {now.getDate()} {MONTHS[now.getMonth()]}
        </span>
        <Touchable style={s.settingsBtn} onClick={onShowSettings} aria-label="Settings">
          <Icon name="settings" />
        </Touchable>
      </div>

      <div style={s.strip}>
        <div style={s.btnRow}>
          <Key icon="rewind" label="Back 20 seconds" onClick={() => skip(-20)} disabled={!currentEpisode} repeat />

          <Key
            icon={playing ? 'pause' : 'play'}
            label={playing ? 'Pause' : 'Play'}
            onClick={togglePlay}
            disabled={!currentEpisode}
            active={playing}
            style={s.playKey}
          />

          <Key icon="list" label="Episodes" onClick={onShowPicker} />
          {/* The key is the indicator: lit when an alarm is set, and carrying
              the time it will go off. */}
          <Key
            icon="alarm"
            label={nextAlarm ? `Alarms, next at ${nextAlarm}` : 'Alarms'}
            onClick={onShowAlarms}
            active={!!nextAlarm}
          >
            {nextAlarm ? (
              <span style={s.stack}>
                <Icon name="alarm" size="0.7em" />
                <span style={s.stackText}>{nextAlarm}</span>
              </span>
            ) : null}
          </Key>
          <Key icon="home" label="House" onClick={onShowHA} style={s.wideKey} />
        </div>
      </div>

      {/* What is playing, on one line just above its progress bar. Nothing
          selected, nothing drawn. */}
      {currentEpisode && (
        <div style={s.nowPlaying}>
          <span style={s.show}>{currentEpisode.podcast.title}</span>
          <span>·</span>
          <span style={s.episodeTitle}>{currentEpisode.title}</span>
        </div>
      )}

      {/* Full bleed on the very bottom edge, with no track behind it: at rest
          there is nothing to see, and playing draws a bar across the foot of
          the stage. While the sleep timer runs, the stretch it will still play
          is drawn dimmer, ending where it will stop. The paddingTop extends the hit area without changing the
          visual strip height. */}
      <div
        style={{ ...s.progressBar, cursor: currentEpisode ? 'pointer' : undefined }}
        onPointerDown={onScrubDown}
        onPointerMove={onScrubMove}
        onPointerUp={onScrubUp}
        onPointerCancel={onScrubUp}
      >
        <div style={s.progressTrack}>
          <div style={{
            ...s.progressFill,
            width: `${position * 100}%`,
            transition: barTransition('width'),
          }} />
          {stopsAt !== null && (
            <div style={{
              ...s.sleepStretch,
              left: `${position * 100}%`, right: `${(1 - stopsAt) * 100}%`,
              transition: barTransition('left'),
            }} />
          )}
        </div>
      </div>

    </div>
  )
}

/**
 * One key in the bottom row: a square, comfortably larger than a fingertip.
 * Play and House share the width that is left.
 */
function Key({ icon, label, onClick, disabled, active, repeat, style, children }: {
  icon: IconName
  label: string
  onClick: () => void
  disabled?: boolean
  active?: boolean
  repeat?: boolean
  style?: React.CSSProperties
  children?: React.ReactNode
}) {
  return (
    <Touchable
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      active={active}
      repeat={repeat}
      style={{ ...s.key, ...style }}
    >
      {children ?? <Icon name={icon} />}
    </Touchable>
  )
}

const KEY_HEIGHT = '11vw'

// How far above the progress bar a touch still scrubs it.
const BAR_REACH = '1.7vw'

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
  controls: {
    position: 'absolute', inset: 'auto 0 0 0',
    paddingTop: 'var(--s-1)',  // the cog is taller than its line
    display: 'flex', flexDirection: 'column',
    background: 'var(--bg)',
  },
  night: { opacity: 'var(--o-night)' },
  settingsBtn: {
    position: 'absolute', right: 0,
    width: '5vw', height: '5vw',
    fontSize: 'var(--t-sm)',
    opacity: 'var(--o-secondary)',
  },
  above: {
    position: 'relative',
    flexShrink: 0,
    paddingTop: 'var(--s-1)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--s-4)',
    fontSize: 'var(--t-sm)',
    opacity: 'var(--o-primary)',
    letterSpacing: 'var(--track-wide)',
    textTransform: 'uppercase',
  },
  aboveItem: {
    display: 'flex', alignItems: 'center', gap: '0.7vw',
    fontVariantNumeric: 'tabular-nums',
  },
  strip: {
    position: 'relative',
    flexShrink: 0,
    padding: 'var(--s-1) var(--s-2)',
  },
  // Nearer the bar it belongs to than the keys. It sits in the bar's reach, so it lets
  // touches through.
  nowPlaying: {
    flexShrink: 0,
    padding: 'var(--s-1) var(--s-2) 0',
    marginBottom: `calc(var(--s-1) - ${BAR_REACH})`,
    pointerEvents: 'none',
    display: 'flex', alignItems: 'center', gap: 'var(--s-1)',
    fontSize: 'var(--t-sm)', lineHeight: 1.2,
    opacity: 'var(--o-secondary)',
  },
  // A long show name gives way before it can crowd out the episode's.
  show: {
    flexShrink: 0, maxWidth: '40%',
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
  },
  episodeTitle: {
    minWidth: 0,
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
  },
  progressBar: {
    flexShrink: 0,
    paddingTop: BAR_REACH,
    background: 'transparent',
  },
  progressTrack: {
    height: '1vw',
    position: 'relative', overflow: 'hidden',
  },
  progressFill: {
    position: 'absolute', inset: '0 auto 0 0',
    background: 'var(--amber)',
    opacity: 'var(--o-primary)',
  },
  sleepStretch: {
    position: 'absolute', top: 0, bottom: 0,
    background: 'var(--amber-dim)',
  },
  btnRow: { display: 'flex', gap: 'var(--s-1)', height: KEY_HEIGHT },
  key: {
    flex: 'none', width: KEY_HEIGHT, height: KEY_HEIGHT,
    fontSize: 'var(--t-lg)',
    flexDirection: 'column',
    gap: '0.4vw',
  },
  wideKey: { flex: 1 },
  // Tier 1: the key you reach for in the dark is the brightest, with the biggest mark.
  playKey: {
    flex: 1,
    fontSize: 'var(--t-xl)',
    opacity: 'var(--o-full)',
  },
  stack: {
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', gap: '0.5vw',
  },
  // As narrow as its longest word: "Mon 07:30" is wider than a square key, so the
  // day goes above the time.
  stackText: {
    width: 'min-content', textAlign: 'center', lineHeight: 1.1,
    fontSize: 'var(--t-sm)',
    fontVariantNumeric: 'tabular-nums',
  },

}

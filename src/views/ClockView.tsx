import { useEffect, useRef, useState } from 'react'
import type { ClockFace } from '../config/clockFaces'
import { iconFor, valueFor } from '../config/ha'
import type { EntityConfig } from '../config/ha'
import type { HAState } from '../hooks/useHA'
import type { PlayerState } from '../hooks/usePlayer'
import ClockTime from '../ui/ClockTime'
import Icon from '../ui/Icon'
import type { IconName } from '../ui/Icon'
import Touchable from '../ui/Touchable'

const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

export interface ClockEntity {
  config: EntityConfig
  state: HAState | null
}

interface Props {
  player: PlayerState
  face: ClockFace
  /** Whether the colon swells and fades. */
  colonPulse: boolean
  /** After dark the whole face is drawn fainter. The sheets are not: they are for reading. */
  night: boolean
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
  player, face, colonPulse, night, nextAlarm, clockEntities, onPlay, onShowPicker, onShowAlarms, onShowHA, onShowSettings,
}: Props) {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    // 1s interval: negligible cost, ensures the display is never more than 1s stale
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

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
    <div style={{ ...s.root, ...(night ? s.night : {}) }}>

      {/* Conditions and date along the top edge: read the room first, then the
          time, which is the thing your eye lands on anyway. */}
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

      <div style={s.clock}>
        <ClockTime face={face} at={now} size="var(--t-display)" fill={CLOCK_INK} pulse={colonPulse} style={s.time} />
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
          the screen. While the sleep timer runs, the stretch it will still play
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

// Out to both sides, but for --s-1. The height is what is left between the weather and the
// keys: it limits only the narrowest times, such as 11:11.
const CLOCK_INK = { width: 98.4, height: 32 }

const s: Record<string, React.CSSProperties> = {
  root: {
    width: '100%', height: '100%',
    display: 'flex', flexDirection: 'column',
  },
  night: { opacity: 'var(--o-night)' },
  settingsBtn: {
    position: 'absolute', right: 0,
    width: '5vw', height: '5vw',
    fontSize: 'var(--t-sm)',
    opacity: 'var(--o-secondary)',
  },
  clock: {
    flex: 1, minHeight: 0,
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center',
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
  time: {
    textShadow: '0 0 60px rgba(232,201,122,0.2)',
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

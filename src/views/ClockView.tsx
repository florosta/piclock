import { useEffect, useRef, useState } from 'react'
import { iconFor, valueFor } from '../config/ha'
import type { EntityConfig } from '../config/ha'
import type { HAState } from '../hooks/useHA'
import type { PlayerState } from '../hooks/usePlayer'
import type { VolumeState } from '../hooks/useVolume'
import Icon from '../ui/Icon'
import type { IconName } from '../ui/Icon'
import Touchable from '../ui/Touchable'

const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function pad(n: number) { return String(n).padStart(2, '0') }
function fmtTimer(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export interface ClockEntity {
  config: EntityConfig
  state: HAState | null
}

interface Props {
  player: PlayerState
  volume: VolumeState
  /** After dark the whole face is drawn fainter. The sheets are not: they are for reading. */
  night: boolean
  /** When the next alarm rings: "07:30", with its day if that is over 24 hours off. */
  nextAlarm: string | null
  /** Entities flagged `clock: true` in config/ha.ts — weather and outdoor temp. */
  clockEntities: ClockEntity[]
  onShowPicker: () => void
  onShowAlarms: () => void
  onShowHA: () => void
  onShowVolume: () => void
  onShowSettings: () => void
}

export default function ClockView({
  player, volume, night, nextAlarm, clockEntities, onShowPicker, onShowAlarms, onShowHA, onShowVolume, onShowSettings,
}: Props) {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    // 1s interval: negligible cost, ensures the display is never more than 1s stale
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const { currentEpisode, playing, progress, sleepTimer, play, stop, skip, seekTo, setSleepTimer, cancelSleepTimer } = player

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

  // Pressing play always arms a 15-min sleep timer — intentional bedtime UX.
  // One key plays and pauses, and always shows which it will do; the timer has
  // its own readout in the now-playing block rather than hiding the key's mark.
  const timerRunning = sleepTimer !== null
  function togglePlay() {
    if (playing) { stop(); cancelSleepTimer() }
    else { play(); setSleepTimer(15) }
  }

  return (
    <div style={{ ...s.root, ...(night ? s.night : {}) }}>

      <div style={s.clock}>
        {/* Conditions and date sit above the numerals: read the room first,
            then the time, which is the thing your eye lands on anyway. */}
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

        <div style={s.time}>{pad(now.getHours())}:{pad(now.getMinutes())}</div>
      </div>

      {/* What is playing, read before the keys that act on it. Nothing selected,
          nothing drawn: no blank gap where a title would be. */}
      {currentEpisode && (
        <div style={s.nowPlaying}>
          <div style={s.showLine}>
            <span style={s.show}>{currentEpisode.podcast.title}</span>
            {timerRunning && (
              <span style={s.sleep} aria-label={`Sleep timer ${fmtTimer(sleepTimer)}`}>
                <Icon name="moon" />
                {fmtTimer(sleepTimer)}
              </span>
            )}
          </div>
          <div style={s.episodeTitle}>{currentEpisode.title}</div>
        </div>
      )}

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

          {/* One volume key rather than two: it carries the level, and opens
              big minus and plus steppers you can hold to run it up or down. */}
          <Key
            icon="volumeUp"
            label={`Volume ${volume.value}%`}
            onClick={onShowVolume}
            style={s.primaryKey}
          >
            <span style={s.stack}>
              <Icon name={volume.value === 0 ? 'volumeDown' : 'volumeUp'} size="0.7em" />
              <span style={s.stackText}>{volume.value}%</span>
            </span>
          </Key>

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
          <Key icon="home" label="House" onClick={onShowHA} />
        </div>
      </div>

      {/* Full bleed on the very bottom edge, with no track behind it: at rest
          there is nothing to see, and playing draws a bar across the foot of
          the screen. The paddingTop extends the hit area without changing the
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
            width: `${(scrubRatio ?? progress) * 100}%`,
            transition: scrubbing.current ? 'none' : 'width 1s linear',
          }} />
        </div>
      </div>

    </div>
  )
}

/**
 * One key in the bottom row. The keys share the width by flex, so the row
 * divides the screen evenly whatever the display width — and every target is
 * comfortably larger than a fingertip. Play/pause takes a larger share.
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
    opacity: 'var(--o-disabled)',
  },
  clock: {
    flex: 1, minHeight: 0,
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center',
    gap: 'var(--s-2)',
  },
  above: {
    position: 'relative',
    width: '100%',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--s-4)',
    fontSize: 'var(--t-md)',
    opacity: 'var(--o-primary)',
    letterSpacing: 'var(--track-wide)',
    textTransform: 'uppercase',
  },
  aboveItem: {
    display: 'flex', alignItems: 'center', gap: '0.7vw',
    fontVariantNumeric: 'tabular-nums',
  },
  time: {
    fontFamily: 'var(--font-display)',
    fontSize: 'var(--t-display)', fontWeight: 200,
    letterSpacing: 'var(--track-display)',
    marginRight: 'calc(var(--track-display) * -1)',
    // Alien Block's ink sits well inside its em box; at 1 the box takes a line
    // of empty space above and below the numerals that the now-playing block
    // needs. 0.8 still clears the ink.
    lineHeight: 0.8,
    textShadow: '0 0 60px rgba(232,201,122,0.2)',
  },
  strip: {
    position: 'relative',
    flexShrink: 0,
    padding: 'var(--s-2) var(--s-4) var(--s-2)',
    display: 'flex', flexDirection: 'column', gap: 'var(--s-2)',
  },
  nowPlaying: {
    flexShrink: 0,
    padding: '0 var(--s-5)',
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--s-1)',
    textAlign: 'center',
  },
  // Sized for the timer whether or not it is running, so starting it does not
  // nudge the clock.
  showLine: {
    display: 'flex', alignItems: 'center', gap: 'var(--s-3)',
    lineHeight: 1, minHeight: 'var(--t-sm)',
    maxWidth: '100%',
    fontSize: 'var(--t-xs)',
    letterSpacing: 'var(--track-wide)',
    textTransform: 'uppercase',
  },
  // One line, always: a long show name ellipses rather than wrapping into the clock.
  show: {
    opacity: 'var(--o-secondary)',
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0,
  },
  // Tier 2: a step up from the show's name beside it, in size and in light.
  sleep: {
    display: 'flex', alignItems: 'center', gap: 'var(--s-1)',
    flexShrink: 0,
    fontSize: 'var(--t-sm)',
    letterSpacing: 'var(--track-label)',
    opacity: 'var(--o-primary)',
    fontVariantNumeric: 'tabular-nums',
  },
  episodeTitle: {
    fontSize: 'var(--t-md)',
    opacity: 'var(--o-primary)',
    lineHeight: 1.2,
    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
    overflow: 'hidden', maxWidth: '100%',
  },
  progressBar: {
    flexShrink: 0,
    paddingTop: '2vw',
    background: 'transparent',
  },
  progressTrack: {
    height: '0.7vw',
    position: 'relative', overflow: 'hidden',
  },
  progressFill: {
    position: 'absolute', inset: '0 auto 0 0',
    background: 'var(--amber-dim)',
  },
  // One height for the row rather than squares: the play key's larger share
  // would otherwise make it taller too, and the now-playing block needs the room.
  btnRow: { display: 'flex', gap: 'var(--s-2)', height: KEY_HEIGHT },
  key: {
    flex: 1,
    fontSize: 'var(--t-lg)',
    flexDirection: 'column',
    gap: '0.4vw',
  },
  // Tier 1: the key you reach for in the dark is the widest, with the biggest mark.
  playKey: {
    flex: 1.6,
    fontSize: 'var(--t-xl)',
    opacity: 'var(--o-full)',
  },
  primaryKey: { opacity: 'var(--o-full)' },
  stack: {
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', gap: '0.5vw',
  },
  stackText: {
    whiteSpace: 'nowrap',
    fontSize: 'var(--t-sm)',
    fontVariantNumeric: 'tabular-nums',
  },

}

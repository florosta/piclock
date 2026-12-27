import { CLOCK_FACES } from '../config/clockFaces'
import type { ClockFace } from '../config/clockFaces'
import { MAX_LEVEL, MIN_LEVEL } from '../config/screen'
import { useCallback, useEffect, useRef } from 'react'
import type { SettingsState } from '../hooks/useSettings'
import type { VolumeState } from '../hooks/useVolume'
import ClockTime from '../ui/ClockTime'
import Icon from '../ui/Icon'
import type { IconName } from '../ui/Icon'
import Scroller from '../ui/Scroller'
import Sheet from '../ui/Sheet'
import Touchable from '../ui/Touchable'


// What the clock face tiles show.
const SAMPLE_TIME = new Date(2000, 0, 1, 12, 34)

const COLOURS = [
  { label: 'Amber',      hex: '#e8c97a' },
  { label: 'Red',        hex: '#e87272' },
  { label: 'Green',      hex: '#7ae8a0' },
  { label: 'Blue',       hex: '#7ab8e8' },
  { label: 'White',      hex: '#dde0e4' },
  { label: 'Dark amber', hex: '#b08030' },
  { label: 'Dark red',   hex: '#b04848' },
  { label: 'Dark green', hex: '#48b078' },
  { label: 'Dark blue',  hex: '#4898c8' },
  { label: 'Slate',      hex: '#8090a0' },
]

interface Props {
  settings: SettingsState
  /** Which of the two brightnesses the slider changes. */
  night: boolean
  volume: VolumeState
  /** Given only on the Pi's own screen. */
  onOpenDesktop?: () => void
  onClose: () => void
}

export default function SettingsSheet({ settings, night, volume, onOpenDesktop, onClose }: Props) {
  const { values, change } = settings
  const brightness = night ? 'nightBrightness' : 'dayBrightness'

  return (
    <Sheet title="Settings" onClose={onClose}>
      <Scroller style={s.body}>
        <VolumeSlider volume={volume} />
        <BrightnessSlider brightness={values[brightness]} setBrightness={level => change({ [brightness]: level })} />
        <ColourPicker accent={values.accentColor} setAccent={accentColor => change({ accentColor })} />
        <FacePicker current={settings.clockFace} setFace={face => change({ clockFace: face.id })} />

        {/* The icon says on or off; the words say what is on. */}
        <Touchable
          style={{ ...s.toggleRow, opacity: values.speechLevelling ? 'var(--o-full)' : 'var(--o-secondary)' }}
          onClick={() => change({ speechLevelling: !values.speechLevelling })}
          aria-label={values.speechLevelling ? 'Turn speech levelling off' : 'Turn speech levelling on'}
        >
          <Icon name={values.speechLevelling ? 'toggleOn' : 'toggleOff'} />
          <span>Speech levelling</span>
        </Touchable>

        {onOpenDesktop && (
          <Touchable style={s.systemRow} onClick={onOpenDesktop} aria-label="Desktop">
            <Icon name="desktop" />
            <span>Desktop</span>
          </Touchable>
        )}

        <Touchable style={s.systemRow} onClick={settings.shutdown} aria-label="Power off">
          <Icon name="power" />
          <span>Power off</span>
        </Touchable>
      </Scroller>
    </Sheet>
  )
}

function VolumeSlider({ volume }: { volume: VolumeState }) {
  return (
    <Slider
      icon={volume.value === 0 ? 'volumeDown' : 'volumeUp'}
      percent={volume.value}
      ratio={volume.value / 100}
      onRatio={ratio => volume.set(ratio * 100)}
    >
      {!volume.systemVolume && <span style={s.colourLabel}>app only</span>}
    </Slider>
  )
}

function BrightnessSlider({ brightness, setBrightness }: {
  brightness: number
  setBrightness: (v: number) => void
}) {
  return (
    <Slider
      icon="sun"
      percent={Math.round((brightness / MAX_LEVEL) * 100)}
      ratio={(brightness - MIN_LEVEL) / (MAX_LEVEL - MIN_LEVEL)}
      onRatio={ratio => setBrightness(Math.round(MIN_LEVEL + ratio * (MAX_LEVEL - MIN_LEVEL)))}
    />
  )
}

function ColourPicker({ accent, setAccent }: { accent: string; setAccent: (hex: string) => void }) {
  return (
    <div style={s.colourBlock}>
      <span style={s.colourLabel}>Colour</span>
      <div style={s.swatches}>
        {COLOURS.map(({ label, hex }) => {
          const active = hex.toLowerCase() === accent.toLowerCase()
          return (
            <Touchable
              key={hex}
              style={{ ...s.swatchOuter, background: active ? 'var(--surface-track)' : 'transparent' }}
              onClick={() => setAccent(hex)}
              aria-label={label}
            >
              <div style={{ ...s.swatchInner, background: hex }} />
            </Touchable>
          )
        })}
      </div>
    </div>
  )
}

function FacePicker({ current, setFace }: { current: ClockFace; setFace: (face: ClockFace) => void }) {
  return (
    <div style={s.colourBlock}>
      <span style={s.colourLabel}>Clock face</span>
      <div style={s.faces}>
        {CLOCK_FACES.map(face => (
          <Touchable
            key={face.id}
            style={{ ...s.face, background: face.id === current.id ? 'var(--surface-track)' : 'transparent' }}
            onClick={() => setFace(face)}
            aria-label={face.label}
          >
            <ClockTime face={face} at={SAMPLE_TIME} size="var(--t-lg)" />
          </Touchable>
        ))}
      </div>
    </div>
  )
}

/** `ratio` is how full the track is, 0 to 1; `onRatio` gets the same from a touch or drag. */
function Slider({ icon, percent, ratio, onRatio, children }: {
  icon: IconName
  percent: number
  ratio: number
  onRatio: (ratio: number) => void
  children?: React.ReactNode
}) {
  const track = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  const setFromX = useCallback((clientX: number) => {
    const node = track.current
    if (!node) return
    const r = node.getBoundingClientRect()
    onRatio(Math.max(0, Math.min(1, (clientX - r.left) / r.width)))
  }, [onRatio])

  useEffect(() => {
    function move(e: PointerEvent) { if (dragging.current) setFromX(e.clientX) }
    function up() { dragging.current = false }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [setFromX])

  return (
    <div style={s.sliderBlock}>
      <div style={s.sliderHead}>
        <Icon name={icon} />
        <span style={s.sliderValue}>{percent}%</span>
      </div>
      <div
        ref={track}
        style={s.track}
        onPointerDown={e => { dragging.current = true; setFromX(e.clientX) }}
      >
        <div style={s.trackBase} />
        <div style={{ ...s.trackFill, width: `${Math.max(0, ratio * 100)}%` }} />
      </div>
      {children}
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  body: {
    flex: 1, minHeight: 0,
    display: 'flex', flexDirection: 'column', gap: 'var(--s-1)',
    padding: '0 var(--s-2) var(--s-2)',
  },

  sliderBlock: {
    padding: 'var(--s-1) var(--s-2)',
    borderRadius: 'var(--r-md)',
    background: 'var(--surface-raised)',
    display: 'flex', alignItems: 'center', gap: 'var(--s-2)',
  },
  // One width whatever the value, so the tracks line up and none moves mid-drag.
  sliderHead: {
    width: '15vw', flexShrink: 0,
    display: 'flex', alignItems: 'center', gap: 'var(--s-2)',
    fontSize: 'var(--t-md)',
  },
  sliderValue: {
    fontSize: 'var(--t-lg)', fontWeight: 200, lineHeight: 1,
    fontVariantNumeric: 'tabular-nums',
  },
  track: {
    flex: 1, height: 'var(--tap)',
    display: 'flex', alignItems: 'center',
    position: 'relative',
    touchAction: 'none',
  },
  trackBase: {
    position: 'absolute', inset: 'auto 0', top: '50%',
    transform: 'translateY(-50%)',
    height: '2.4vw',
    background: 'var(--surface-track)',
    borderRadius: '999px',
    pointerEvents: 'none',
  },
  trackFill: {
    position: 'absolute', left: 0, top: '50%',
    transform: 'translateY(-50%)',
    height: '2.4vw',
    background: 'var(--amber-dim)',
    borderRadius: '999px',
    pointerEvents: 'none',
  },

  toggleRow: {
    display: 'flex', alignItems: 'center', gap: 'var(--s-2)',
    minHeight: 'var(--tap)',
    padding: '0 var(--s-2)',
    borderRadius: 'var(--r-md)',
    background: 'var(--surface-raised)',
    fontSize: 'var(--t-md)',
    width: '100%',
  },

  systemRow: {
    display: 'flex', alignItems: 'center', gap: 'var(--s-2)',
    minHeight: 'var(--tap)',
    padding: '0 var(--s-2)',
    borderRadius: 'var(--r-md)',
    background: 'var(--surface-raised)',
    fontSize: 'var(--t-md)',
    width: '100%',
  },

  colourBlock: {
    padding: 'var(--s-1) var(--s-2)',
    borderRadius: 'var(--r-md)',
    background: 'var(--surface-raised)',
    display: 'flex', flexDirection: 'column', gap: 'var(--s-1)',
  },
  colourLabel: {
    fontSize: 'var(--t-xs)',
    opacity: 'var(--o-secondary)',
    letterSpacing: 'var(--track-label)',
  },
  swatches: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  },
  faces: {
    display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 'var(--s-1)',
  },
  face: {
    height: 'var(--tap)',
    borderRadius: 'var(--r-md)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  swatchOuter: {
    width: '8vw', height: '8vw',
    borderRadius: '50%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  swatchInner: {
    width: '5.5vw', height: '5.5vw',
    borderRadius: '50%',
    flexShrink: 0,
  },
}

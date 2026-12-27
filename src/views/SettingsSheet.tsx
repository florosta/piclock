import { useState } from 'react'
import { MAX_LEVEL, MIN_LEVEL } from '../config/screen'
import type { SettingsState } from '../hooks/useSettings'
import type { VolumeState } from '../hooks/useVolume'
import Scroller from '../ui/Scroller'
import Sheet from '../ui/Sheet'
import Slider from '../ui/Slider'
import { s as sheet } from '../ui/styles'
import { ActionRow, AlarmPage, DisplayPage, PodcastsPage, SystemPage } from './SettingsPages'

const PAGES = [
  { name: 'Display', icon: 'moon' },
  { name: 'Podcasts', icon: 'list' },
  { name: 'Alarm', icon: 'alarm' },
  { name: 'System', icon: 'power' },
] as const

type Page = typeof PAGES[number]['name']

interface Props {
  settings: SettingsState
  /** Which of the two brightnesses the slider changes. */
  night: boolean
  volume: VolumeState
  /** Given only on the Pi's own screen. */
  onOpenDesktop?: () => void
  onClose: () => void
}

/** Two levels: what you reach for in the dark, then a page each for the rest. */
export default function SettingsSheet({ settings, night, volume, onOpenDesktop, onClose }: Props) {
  const [page, setPage] = useState<Page | null>(null)

  return (
    <Sheet title={page ?? 'Settings'} onBack={page ? () => setPage(null) : undefined} onClose={onClose}>
      <Scroller style={s.body}>
        {page === null && (
          <>
            <VolumeSlider volume={volume} />
            <BrightnessSlider settings={settings} night={night} />
            <div style={s.pages}>
              {PAGES.map(({ name, icon }) => (
                <ActionRow key={name} icon={icon} name={name} onClick={() => setPage(name)} />
              ))}
            </div>
          </>
        )}
        {page === 'Display' && <DisplayPage settings={settings} />}
        {page === 'Podcasts' && <PodcastsPage settings={settings} />}
        {page === 'Alarm' && <AlarmPage settings={settings} />}
        {page === 'System' && <SystemPage settings={settings} onOpenDesktop={onOpenDesktop} />}
      </Scroller>
    </Sheet>
  )
}

function VolumeSlider({ volume }: { volume: VolumeState }) {
  return (
    <Slider
      icon={volume.value === 0 ? 'volumeDown' : 'volumeUp'}
      label="Volume"
      percent={volume.value}
      ratio={volume.value / 100}
      onRatio={ratio => volume.set(ratio * 100)}
    >
      {!volume.systemVolume && <span style={sheet.label}>app only</span>}
    </Slider>
  )
}

function BrightnessSlider({ settings: { values, change }, night }: { settings: SettingsState; night: boolean }) {
  const which = night ? 'nightBrightness' : 'dayBrightness'
  const level = values[which]
  return (
    <Slider
      icon="sun"
      label={night ? 'Night brightness' : 'Day brightness'}
      percent={Math.round((level / MAX_LEVEL) * 100)}
      ratio={(level - MIN_LEVEL) / (MAX_LEVEL - MIN_LEVEL)}
      onRatio={ratio => change({ [which]: Math.round(MIN_LEVEL + ratio * (MAX_LEVEL - MIN_LEVEL)) })}
    />
  )
}

const s: Record<string, React.CSSProperties> = {
  body: {
    flex: 1, minHeight: 0,
    display: 'flex', flexDirection: 'column', gap: 'var(--s-1)',
    padding: '0 var(--s-2) var(--s-2)',
  },
  // Two by two, so the first level never needs scrolling.
  pages: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--s-1)' },
}

import { useState } from 'react'
import { MAX_LEVEL } from '../config/screen'
import { LIMITS } from '../config/settings'
import type { Limit } from '../config/settings'
import type { SettingsState } from '../hooks/useSettings'
import type { VolumeState } from '../hooks/useVolume'
import Scroller from '../ui/Scroller'
import Sheet from '../ui/Sheet'
import Slider from '../ui/Slider'
import { s as sheet } from '../ui/styles'
import { ActionLine, AlarmPage, DisplayPage, PodcastsPage, SystemPage } from './SettingsPages'

const PAGES = ['Display', 'Podcasts', 'Alarm', 'System'] as const

type Page = typeof PAGES[number]

// Not in LIMITS: it belongs to the Pi's sound system, not to the settings.
const VOLUME: Limit = { min: 0, max: 100, step: 1 }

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
      <Scroller style={sheet.list}>
        <div style={sheet.rows}>
          {page === null && (
            <>
              <VolumeSlider volume={volume} />
              <BrightnessSlider settings={settings} night={night} />
              <div style={sheet.pairs}>
                {PAGES.map(name => <ActionLine key={name} name={name} onClick={() => setPage(name)} />)}
              </div>
            </>
          )}
          {page === 'Display' && <DisplayPage settings={settings} />}
          {page === 'Podcasts' && <PodcastsPage settings={settings} />}
          {page === 'Alarm' && <AlarmPage settings={settings} />}
          {page === 'System' && <SystemPage settings={settings} onOpenDesktop={onOpenDesktop} />}
        </div>
      </Scroller>
    </Sheet>
  )
}

function VolumeSlider({ volume }: { volume: VolumeState }) {
  return (
    <Slider
      icon={volume.value === 0 ? 'volumeDown' : 'volumeUp'}
      label="Volume"
      note={volume.systemVolume ? undefined : 'app only'}
      value={volume.value}
      shown={String(volume.value)}
      limit={VOLUME}
      onChange={volume.set}
    />
  )
}

function BrightnessSlider({ settings: { values, change }, night }: { settings: SettingsState; night: boolean }) {
  const which = night ? 'nightBrightness' : 'dayBrightness'
  const level = values[which]
  return (
    <Slider
      key={which}  // a drag as night falls ends there, and does not go on in the other one
      icon={night ? 'moon' : 'sun'}
      label={night ? 'Brightness at night' : 'Brightness'}
      value={level}
      shown={String(Math.round((level / MAX_LEVEL) * 100))}
      limit={LIMITS[which]}
      onChange={next => change({ [which]: next })}
    />
  )
}

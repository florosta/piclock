import { useEffect, useState } from 'react'
import { usePlayer } from './hooks/usePlayer'
import { useEpisodes } from './hooks/useEpisodes'
import { ON_PANEL, useBacklight } from './hooks/useBacklight'
import { useAlarms } from './hooks/useAlarms'
import { useHA } from './hooks/useHA'
import { useHouse } from './hooks/useHouse'
import { useVolume } from './hooks/useVolume'
import { useSettings } from './hooks/useSettings'
import { CLOCK_ENTITIES } from './config/ha'
import { pickDefaultEpisode } from './lib/library'
import ClockView from './views/ClockView'
import EpisodePicker from './views/EpisodePicker'
import AlarmManager from './views/AlarmManager'
import AlarmFiring from './views/AlarmFiring'
import HADashboard from './views/HADashboard'
import NightFace from './views/NightFace'
import SettingsSheet from './views/SettingsSheet'

export default function App() {
  const episodes = useEpisodes()
  const player = usePlayer(ep => episodes.settle(ep), ep => episodes.hide(ep))
  const alarms = useAlarms()
  const ha = useHA()
  const house = useHouse()
  const volume = useVolume(player.speech.setGain)
  const settings = useSettings()
  const { speechLevelling, sleepTimerMinutes, snoozeMinutes } = settings.values
  const backlight = useBacklight(alarms.firingAlarm !== null, settings.values)
  // Asleep at night: the face holds still.
  const still = backlight.night && backlight.asleep
  useEffect(() => {
    player.speech.setLevelling(speechLevelling)
  }, [player.speech, speechLevelling])

  const [showPicker, setShowPicker] = useState(false)
  const [showAlarms, setShowAlarms] = useState(false)
  const [showHA, setShowHA] = useState(false)
  const [showSettings, setShowSettings] = useState(false)

  // When a list arrives and nothing is selected (first load, or the selected episode
  // was finished or deleted), select the default without playing it. Keyed on the
  // list alone. The list leaves out episodes being finished or removed, so the one
  // just let go of cannot be picked again while the server still holds it.
  useEffect(() => {
    if (player.currentEpisode) return
    const next = pickDefaultEpisode(episodes.episodes, Date.now())
    if (next) player.select(next)
  }, [episodes.episodes])

  // Playing always arms the sleep timer.
  function playToSleep() {
    player.play()
    player.setSleepTimer(sleepTimerMinutes)
  }

  async function openDesktop() {
    // Saves the place, but never finishes the episode: the browser closing could cut that short.
    await player.unload()
    // Still here: a fresh list selects an episode again.
    if (!await settings.openDesktop()) episodes.refresh()
  }

  return (
    <>
      <audio ref={player.audioRef} style={{ display: 'none' }} />

      <ClockView
        player={player}
        night={backlight.night}
        still={still}
        asleep={backlight.asleep}
        timerLength={sleepTimerMinutes * 60}
        nextAlarm={alarms.nextAlarm}
        clockEntities={CLOCK_ENTITIES.map(config => ({
          config,
          state: ha.states.find(s => s.entity_id === config.id) ?? null,
        }))}
        onPlay={playToSleep}
        onShowPicker={() => { episodes.refresh(); setShowPicker(true) }}
        onShowAlarms={() => setShowAlarms(true)}
        onShowHA={() => { house.refresh(); setShowHA(true) }}
        onShowSettings={() => setShowSettings(true)}
      />

      {showPicker && (
        <EpisodePicker
          episodes={episodes}
          currentEpisode={player.currentEpisode}
          elapsed={player.elapsed}
          onSelect={ep => { player.select(ep); playToSleep(); setShowPicker(false) }}
          onDelete={async ep => {
            // Hidden before unload clears the player, so a list landing while the
            // session closes cannot re-select it. remove() releases it if the delete fails.
            // Every delete then waits for any close and save still in flight (a stop or
            // switch away from this episode a moment ago), so the delete cannot overtake them.
            // Caught, so the picker's promise never rejects: it re-enables the row either way.
            // remove() never rejects, so a throw here means the delete was never sent:
            // the row comes back rather than staying hidden over a file still there.
            try {
              episodes.hide(ep)
              if (ep.id === player.currentEpisode?.id) await player.unload()
              await player.settled()
              await episodes.remove(ep)
            } catch (e) {
              console.error('Delete failed', e)
              // pending is a set, so this can also release an id the player's own
              // finish hid. Reachable only if unload() or settled() rejects.
              episodes.unhide(ep)
            }
          }}
          onClose={() => setShowPicker(false)}
        />
      )}

      {showAlarms && (
        <AlarmManager
          alarms={alarms.alarms}
          onAdd={alarms.addAlarm}
          onEdit={alarms.editAlarm}
          onToggle={alarms.toggleAlarm}
          onDelete={alarms.deleteAlarm}
          onClose={() => setShowAlarms(false)}
        />
      )}

      {showHA && (
        <HADashboard
          house={house}
          onClose={() => setShowHA(false)}
        />
      )}

      {showSettings && (
        <SettingsSheet
          settings={settings}
          night={backlight.night}
          volume={volume}
          onOpenDesktop={ON_PANEL ? openDesktop : undefined}
          onClose={() => setShowSettings(false)}
        />
      )}

      {backlight.shielded && <NightFace dark={still} />}

      {alarms.firingAlarm && (
        <AlarmFiring
          face={settings.clockFace}
          snoozeMinutes={snoozeMinutes}
          onDismiss={alarms.dismiss}
          onSnooze={alarms.snooze}
        />
      )}
    </>
  )
}

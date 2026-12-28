import { useEffect, useRef } from 'react'
import { usePlayer } from './hooks/usePlayer'
import { useEpisodes } from './hooks/useEpisodes'
import { ON_PANEL, useBacklight } from './hooks/useBacklight'
import { useAlarms } from './hooks/useAlarms'
import { useHA } from './hooks/useHA'
import { useHouse } from './hooks/useHouse'
import { useNewContentShield } from './hooks/useNewContentShield'
import { useVolume } from './hooks/useVolume'
import { useSettings } from './hooks/useSettings'
import { usePanel } from './hooks/usePanel'
import { CLOCK_ENTITIES } from './config/ha'
import { pickDefaultEpisode } from './lib/library'
import PanelField from './ui/PanelField'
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
  const haStates = useHA()
  const house = useHouse()
  const volume = useVolume(player.speech.setGain)
  const settings = useSettings()
  const { speechLevelling, sleepTimerMinutes, snoozeMinutes, sideBarColour, panelColour, digitGap } = settings.values
  const ringing = alarms.firingAlarm !== null
  const backlight = useBacklight(ringing, settings.values)
  // Asleep at night: the face holds still.
  const still = backlight.night && backlight.asleep
  useEffect(() => {
    player.speech.setLevelling(speechLevelling)
  }, [player.speech, speechLevelling])

  // An alarm is heard alone. Whether or not anything is playing, as a slow stream may be about to.
  // Nobody chose this stop, so it never finishes the episode, and nothing starts it again.
  const { stop, cancelSleepTimer } = player
  useEffect(() => {
    if (!ringing) return
    stop(false)
    cancelSleepTimer()
  }, [ringing, stop, cancelSleepTimer])

  // What was beneath an alarm is new under a finger too, once the alarm has gone.
  const beneathAlarm = useRef<HTMLDivElement>(null)
  useNewContentShield(beneathAlarm, String(ringing))

  const panel = usePanel(opened => {
    if (opened === 'episodes') episodes.refresh()
    if (opened === 'alarms') alarms.refresh()
    if (opened === 'house') house.refresh()
    if (opened === 'settings') volume.refresh()
  })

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

      <div ref={beneathAlarm} style={{ display: 'contents' }}>
        <ClockView
          player={player}
          night={backlight.night}
          still={still}
          asleep={backlight.asleep}
          panel={panel.open}
          nextAlarm={alarms.nextAlarm}
          sideBarColour={sideBarColour}
          digitGap={digitGap}
          clockEntities={CLOCK_ENTITIES.map(config => ({
            config,
            state: haStates.find(s => s.entity_id === config.id)?.state ?? '',
          }))}
          onPlay={playToSleep}
          onPanel={panel.press}
        />

        <PanelField open={panel.open !== null} visit={panel.visit} inColour={panelColour} night={backlight.night} still={still}>
          {panel.drawn === 'episodes' && (
            <EpisodePicker
              episodes={episodes}
              currentEpisode={player.currentEpisode}
              elapsed={player.elapsed}
              onSelect={ep => { player.select(ep); playToSleep(); panel.close() }}
              onDelete={async ep => {
                // Hidden before unload clears the player, so a list landing while the
                // session closes cannot re-select it. remove() releases it if the delete fails.
                // Every delete then waits for any close and save still in flight (a stop or
                // switch away from this episode a moment ago), so the delete cannot overtake them.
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
              onClose={panel.close}
            />
          )}

          {panel.drawn === 'alarms' && (
            <AlarmManager
              alarms={alarms.alarms}
              loading={alarms.loading}
              error={alarms.error}
              onAdd={alarms.addAlarm}
              onEdit={alarms.editAlarm}
              onToggle={alarms.toggleAlarm}
              onDelete={alarms.deleteAlarm}
              onClose={panel.close}
            />
          )}

          {panel.drawn === 'house' && (
            <HADashboard
              house={house}
              onClose={panel.close}
            />
          )}

          {panel.drawn === 'settings' && (
            <SettingsSheet
              settings={settings}
              night={backlight.night}
              volume={volume}
              onOpenDesktop={ON_PANEL ? openDesktop : undefined}
              onClose={panel.close}
            />
          )}
        </PanelField>
      </div>

      {backlight.shielded && <NightFace dark={still} />}

      {ringing && (
        <AlarmFiring
          snoozeMinutes={snoozeMinutes}
          digitGap={digitGap}
          onDismiss={() => alarms.answer('dismiss')}
          onSnooze={() => alarms.answer('snooze')}
        />
      )}
    </>
  )
}

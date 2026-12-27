import { useCallback, useEffect, useRef, useState } from 'react'
import type { Episode } from '../types'
import { isPlayed, savedProgress } from '../lib/library'
import { createListenTracker } from '../lib/listenTracker'
import { newestPlace, placeToSend, type Place } from '../lib/place'
import { MOVE_SAVE_DELAY_MS, SAVE_TIMEOUT_MS } from '../config/library'
import { useSpeechChain, type SpeechChainControls } from './useSpeechChain'

export interface PlayerState {
  audioRef: React.RefObject<HTMLAudioElement | null>
  currentEpisode: Episode | null
  playing: boolean
  progress: number        // 0–1
  elapsed: number         // seconds
  sleepTimer: number | null  // seconds remaining, null = off
  select: (episode: Episode) => void   // load without playing; the one already playing plays on
  play: () => void                     // play current episode
  stop: () => void                     // pause
  unload: () => Promise<void>          // stop without finishing, then select nothing;
                                       // resolves once the session close and save were tried,
                                       // including an earlier stop's still in flight
  settled: () => Promise<void>         // resolves once every close and save already started
                                       // (for any episode) was tried; a delete waits for it
  skip: (seconds: number) => void
  seekTo: (ratio: number) => void
  setSleepTimer: (minutes: number) => void
  cancelSleepTimer: () => void
  speech: SpeechChainControls          // the podcast's speech chain and output gain
}

const sendJson = (method: 'POST' | 'PATCH', path: string, body: unknown, signal?: AbortSignal) =>
  fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })

const postJson = (path: string, body: unknown) => sendJson('POST', path, body)

function reportProgress(ep: Episode, currentTime: number, duration: number): Promise<void> {
  if (!duration) return Promise.resolve()
  // Position only: an episode is finished solely by settle(), via the finish route,
  // so progress stays below the played threshold even when the position is past it.
  // Timed out, because every delete waits for saves in flight: a hung save gives up
  // (the position is lost) rather than hold a delete for minutes.
  return sendJson('PATCH', `/api/abs-progress/${ep.podcast.itemId}/${ep.id}`, {
    currentTime, duration, progress: savedProgress(currentTime, duration),
  }, AbortSignal.timeout(SAVE_TIMEOUT_MS)).then(() => {}, () => {})
}

// A stop past the played threshold finishes the episode. onFinishing runs at that
// moment, synchronously, as the player lets go of it; onRemoved runs once the
// finish call has completed, whether or not it succeeded.
export function usePlayer(
  onRemoved: (episode: Episode) => void,
  onFinishing: (episode: Episode) => void,
): PlayerState {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  // Set below, once unload() exists. The speech chain calls it only from its
  // own events, after render, when the context will not run again: save the
  // position and close the session, then reload (the chain stays off this boot).
  const reloadUnprocessedRef = useRef(() => {})
  const speech = useSpeechChain(audioRef, () => reloadUnprocessedRef.current())
  const [currentEpisode, setCurrentEpisode] = useState<Episode | null>(null)
  // Ref mirrors state so play() can read the current episode without a stale closure.
  // Both must be updated together in select() and clear(). Do not remove the ref.
  const currentEpisodeRef = useRef<Episode | null>(null)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [sleepTimerEnds, setSleepTimerEnds] = useState<number | null>(null)
  const [sleepTimer, setSleepTimerDisplay] = useState<number | null>(null)
  // Desired seek position to apply once duration is known after a src change; null once
  // applied. Until then this is the episode's place, not the element's currentTime of 0.
  const startTimeRef = useRef<number | null>(null)
  // The tracker times out its own posts (see createListenTracker). The finish POST
  // has no timeout: giving up early would release the hidden row mid-delete.
  const [tracker] = useState(() => createListenTracker(
    (path, body, signal) => sendJson('POST', path, body, signal),
  ))
  // The listening session opened by play(), or null once settle() has run.
  // Holding the open() promise lets close() wait for a session still opening.
  const sessionRef = useRef<Promise<void> | null>(null)
  // Whether anything was heard, or the place moved, since play() opened the session. If
  // not, the place is only where it was to start from: sending it, or dating it now,
  // could replace a later one from another device.
  const heardOrMovedRef = useRef(false)
  // The close and save of the latest settle that did not finish, so unload() can
  // wait for one still in flight from an earlier stop before a delete goes out.
  const lastSettleRef = useRef<Promise<void>>(Promise.resolve())
  // The clock's own last place for each episode, since the list can be older.
  const placesRef = useRef(new Map<string, Place>())
  // Set while a place moved without playing waits to be saved.
  const moveSaveRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onRemovedRef = useRef(onRemoved)
  const onFinishingRef = useRef(onFinishing)
  useEffect(() => { onRemovedRef.current = onRemoved; onFinishingRef.current = onFinishing })

  const saveProgress = useCallback((ep: Episode, position: number, duration: number): Promise<void> => {
    if (duration) placesRef.current.set(ep.id, { position, at: Date.now() })
    return reportProgress(ep, position, duration)
  }, [])

  const showPlace = useCallback((position: number, duration: number) => {
    setProgress(duration > 0 ? position / duration : 0)
    setElapsed(position)
  }, [])

  // Detach the current episode: nothing selected, nothing loaded.
  const clear = useCallback(() => {
    const el = audioRef.current
    if (el) { el.pause(); el.src = '' }
    setPlaying(false)
    setProgress(0); setElapsed(0)
    setSleepTimerEnds(null)
    currentEpisodeRef.current = null
    setCurrentEpisode(null)
  }, [])

  // Runs once per play(), after the audio is paused, whichever way playback stopped.
  // Past the played threshold this finishes the episode, and the server deletes its file.
  // Otherwise the returned promise resolves once the session close and save were tried,
  // this one's and any earlier one's still in flight.
  const settle = useCallback((ep: Episode, position: number, duration: number, mayFinish = true): Promise<void> => {
    const session = sessionRef.current
    if (!session) return lastSettleRef.current
    sessionRef.current = null
    if (mayFinish && isPlayed(position, duration)) {
      // Out of the player before anything async starts: play() then finds nothing
      // selected and cannot restart the file the finish route is about to delete.
      clear()
      // A moved place still waiting to be saved must not land after the finish.
      placesRef.current.delete(ep.id)
      onFinishingRef.current(ep)
      session
        .then(() => tracker.close(duration, duration))
        .then(() => postJson(`/api/episodes/${ep.podcast.itemId}/${ep.id}/finish`, { duration }))
        .catch(() => {})
        .then(() => onRemovedRef.current(ep))
      return Promise.resolve()
    }
    const settled = Promise.all(heardOrMovedRef.current
      ? [
          lastSettleRef.current,
          session.then(() => tracker.close(position, duration)),
          saveProgress(ep, position, duration),
        ]
      : [lastSettleRef.current, session.then(() => tracker.close())],
    ).then(() => {})
    lastSettleRef.current = settled
    return settled
  }, [tracker, clear, saveProgress])

  // Settle the current episode where it is. Callers pause first. Before its length is
  // known nothing has been heard, so that never finishes it.
  const settleCurrent = useCallback((mayFinish = true): Promise<void> => {
    const el = audioRef.current
    const ep = currentEpisodeRef.current
    if (!el || !ep) return lastSettleRef.current
    const { position, duration } = placeToSend(startTimeRef.current, el, ep.duration)
    return settle(ep, position, duration, mayFinish && startTimeRef.current === null)
  }, [settle])

  // Save a place moved without playing now, if one is waiting. Position only, and never
  // past the played threshold: nothing on this path may finish an episode. Read now,
  // before the caller clears the src; sent after the last stop's save, so ABS ends at
  // this position, not that one, and not at all if a newer place was saved meanwhile.
  const saveMoved = useCallback((): Promise<void> => {
    const el = audioRef.current
    const ep = currentEpisodeRef.current
    if (moveSaveRef.current === null) return lastSettleRef.current
    clearTimeout(moveSaveRef.current)
    moveSaveRef.current = null
    if (!el || !ep) return lastSettleRef.current
    const { position, duration } = placeToSend(startTimeRef.current, el, ep.duration)
    if (duration && !isPlayed(position, duration)) {
      const place: Place = { position, at: Date.now() }
      placesRef.current.set(ep.id, place)
      lastSettleRef.current = lastSettleRef.current.then(() =>
        placesRef.current.get(ep.id) === place ? reportProgress(ep, position, duration) : undefined)
    }
    return lastSettleRef.current
  }, [])

  // Attach audio event listeners once
  useEffect(() => {
    const el = audioRef.current
    if (!el) return
    const onTimeUpdate = () => {
      if (el.duration && startTimeRef.current === null) showPlace(el.currentTime, el.duration)
    }
    const onDurationChange = () => {
      if (startTimeRef.current !== null && el.duration) {
        if (startTimeRef.current > 0) el.currentTime = startTimeRef.current
        startTimeRef.current = null
      }
    }
    const onPlaying = () => { heardOrMovedRef.current = true }
    // The stream died: stop here, and have the next play load it again from this place.
    const onError = () => {
      const ep = currentEpisodeRef.current
      // Emptying the src raises an error too, which is not a failure.
      if (!ep || !el.error || el.getAttribute('src') === '') return
      const { position } = placeToSend(startTimeRef.current, el, ep.duration)
      el.pause()
      setPlaying(false)
      setSleepTimerEnds(null)
      settleCurrent(false)
      el.src = ''
      startTimeRef.current = position
      showPlace(position, ep.duration)
    }
    const onEnded = () => { setPlaying(false); setSleepTimerEnds(null); settleCurrent() }
    el.addEventListener('timeupdate', onTimeUpdate)
    el.addEventListener('durationchange', onDurationChange)
    el.addEventListener('playing', onPlaying)
    el.addEventListener('ended', onEnded)
    el.addEventListener('error', onError)
    return () => {
      el.removeEventListener('timeupdate', onTimeUpdate)
      el.removeEventListener('durationchange', onDurationChange)
      el.removeEventListener('playing', onPlaying)
      el.removeEventListener('ended', onEnded)
      el.removeEventListener('error', onError)
    }
  }, [settleCurrent, showPlace])

  // Sleep timer countdown — auto-pauses when it hits zero
  useEffect(() => {
    if (sleepTimerEnds === null) { setSleepTimerDisplay(null); return }
    const tick = () => {
      const remaining = Math.ceil((sleepTimerEnds - Date.now()) / 1000)
      if (remaining <= 0) {
        audioRef.current?.pause()
        setPlaying(false)
        setSleepTimerEnds(null)
        settleCurrent()
      } else {
        setSleepTimerDisplay(remaining)
      }
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [sleepTimerEnds, settleCurrent])

  // 30s progress sync while playing — uses refs so the interval never goes stale.
  // Never settles: finishing happens only when playback stops.
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => {
      const el = audioRef.current
      const ep = currentEpisodeRef.current
      if (el && ep && el.duration && startTimeRef.current === null) {
        saveProgress(ep, el.currentTime, el.duration)
        tracker.sync(el.currentTime, el.duration)
      }
    }, 30_000)
    return () => clearInterval(id)
  }, [playing, tracker, saveProgress])

  // Load episode into audio element without playing. The one already playing plays on;
  // paused, it stays where it is unless another device has moved it since.
  const select = useCallback((episode: Episode) => {
    const el = audioRef.current
    const same = currentEpisodeRef.current?.id === episode.id
    if (same && sessionRef.current) return
    saveMoved()
    const own = placesRef.current.get(episode.id)
    const place = newestPlace(own, { position: episode.startTime ?? 0, at: episode.lastUpdate })
    if (same && place === own) return
    el?.pause()
    // Switching away counts as a stop.
    settleCurrent()
    if (el) el.src = ''
    placesRef.current.set(episode.id, place)
    startTimeRef.current = place.position
    setPlaying(false)
    showPlace(place.position, episode.duration)
    setSleepTimerEnds(null)
    currentEpisodeRef.current = episode
    setCurrentEpisode(episode)
  }, [settleCurrent, saveMoved, showPlace])

  // Play the currently selected episode
  const play = useCallback(() => {
    const el = audioRef.current
    const ep = currentEpisodeRef.current
    if (!el || !ep) return
    const src = `/api/stream/${ep.podcast.itemId}/${ep.audioTrack.ino}`
    // Only reset src if we're loading a different episode
    if (!el.src.endsWith(ep.audioTrack.ino)) {
      el.src = src
    }
    saveMoved()
    // One session per play: keep it if already playing, otherwise replace any left open
    // (the tracker drops an open session without closing it).
    if (!sessionRef.current || el.paused) {
      const prev = sessionRef.current
      const { position, duration } = placeToSend(startTimeRef.current, el, ep.duration)
      const heardOrMoved = heardOrMovedRef.current
      const closePrev = () => heardOrMoved ? tracker.close(position, duration) : tracker.close()
      sessionRef.current = (prev ? prev.then(closePrev) : Promise.resolve())
        .then(() => tracker.open(ep.podcast.itemId, ep.id))
      heardOrMovedRef.current = false
    }
    // Before play(), inside the same gesture, so the audio context may start.
    // Never throws: playback goes ahead whatever happens to the chain.
    speech.start()
    el.play().then(() => setPlaying(true)).catch(console.error)
  }, [tracker, speech, saveMoved])

  const stop = useCallback(() => {
    audioRef.current?.pause()
    setPlaying(false)
    settleCurrent()
  }, [settleCurrent])

  // Stop and select nothing, saving the position but never finishing the episode
  const unload = useCallback(() => {
    audioRef.current?.pause()
    saveMoved()
    const saved = settleCurrent(false)
    clear()
    return saved
  }, [settleCurrent, saveMoved, clear])

  useEffect(() => {
    reloadUnprocessedRef.current = () => { unload().finally(() => location.reload()) }
  }, [unload])

  // Move to a place worked out from the one it is at and the length, all in seconds.
  const move = useCallback((placeFrom: (at: number, length: number) => number) => {
    const el = audioRef.current
    const ep = currentEpisodeRef.current
    if (!el || !ep) return
    const { position, duration } = placeToSend(startTimeRef.current, el, ep.duration)
    const to = placeFrom(position, duration)
    if (startTimeRef.current === null) el.currentTime = to
    else {
      // Nothing loaded yet, as before the first play: start from there once it is.
      startTimeRef.current = to
      showPlace(to, duration)
    }
    // Playing saves itself. Otherwise save soon, so that quick rewinds share one save.
    if (sessionRef.current) { heardOrMovedRef.current = true; return }
    if (moveSaveRef.current !== null) clearTimeout(moveSaveRef.current)
    moveSaveRef.current = setTimeout(saveMoved, MOVE_SAVE_DELAY_MS)
  }, [saveMoved, showPlace])

  const skip = useCallback((seconds: number) => move(at => Math.max(0, at + seconds)), [move])
  const seekTo = useCallback((ratio: number) => move((_, length) => ratio * length), [move])

  const setSleepTimer = useCallback((minutes: number) => {
    setSleepTimerEnds(Date.now() + minutes * 60 * 1000)
  }, [])

  const cancelSleepTimer = useCallback(() => setSleepTimerEnds(null), [])

  const settled = useCallback(() => lastSettleRef.current, [])

  return {
    audioRef, currentEpisode, playing, progress, elapsed, sleepTimer,
    select, play, stop, unload, settled, skip, seekTo, setSleepTimer, cancelSleepTimer, speech,
  }
}

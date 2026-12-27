import { useCallback, useEffect, useRef, useState } from 'react'
import type { Episode } from '../types'
import { isPlayed, savedProgress } from '../lib/library'
import { createListenTracker } from '../lib/listenTracker'
import { SAVE_TIMEOUT_MS } from '../config/library'
import { useSpeechChain, type SpeechChainControls } from './useSpeechChain'

export interface PlayerState {
  audioRef: React.RefObject<HTMLAudioElement | null>
  currentEpisode: Episode | null
  playing: boolean
  progress: number        // 0–1
  elapsed: number         // seconds
  sleepTimer: number | null  // seconds remaining, null = off
  select: (episode: Episode) => void   // load without playing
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
  // Desired seek position to apply once duration is known after a src change
  const startTimeRef = useRef(0)
  // The tracker times out its own posts (see createListenTracker). The finish POST
  // has no timeout: giving up early would release the hidden row mid-delete.
  const [tracker] = useState(() => createListenTracker(
    (path, body, signal) => sendJson('POST', path, body, signal),
  ))
  // The listening session opened by play(), or null once settle() has run.
  // Holding the open() promise lets close() wait for a session still opening.
  const sessionRef = useRef<Promise<void> | null>(null)
  // The close and save of the latest settle that did not finish, so unload() can
  // wait for one still in flight from an earlier stop before a delete goes out.
  const lastSettleRef = useRef<Promise<void>>(Promise.resolve())
  // The position last sent for each episode, so switching away right after a stop
  // does not send that stop's save a second time.
  const savedAtRef = useRef(new Map<string, number>())
  const onRemovedRef = useRef(onRemoved)
  const onFinishingRef = useRef(onFinishing)
  useEffect(() => { onRemovedRef.current = onRemoved; onFinishingRef.current = onFinishing })

  const saveProgress = useCallback((ep: Episode, position: number, duration: number): Promise<void> => {
    if (duration) savedAtRef.current.set(ep.id, position)
    return reportProgress(ep, position, duration)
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
      onFinishingRef.current(ep)
      session
        .then(() => tracker.close(duration, duration))
        .then(() => postJson(`/api/episodes/${ep.podcast.itemId}/${ep.id}/finish`, { duration }))
        .catch(() => {})
        .then(() => onRemovedRef.current(ep))
      return Promise.resolve()
    }
    const settled = Promise.all([
      lastSettleRef.current,
      session.then(() => tracker.close(position, duration)),
      saveProgress(ep, position, duration),
    ]).then(() => {})
    lastSettleRef.current = settled
    return settled
  }, [tracker, clear, saveProgress])

  // Settle the current episode at the element's position. Callers pause first.
  const settleCurrent = useCallback((mayFinish = true): Promise<void> => {
    const el = audioRef.current
    const ep = currentEpisodeRef.current
    return el && ep ? settle(ep, el.currentTime, el.duration, mayFinish) : lastSettleRef.current
  }, [settle])

  // With no session to settle (never played, or already stopped), a position scrubbed
  // while paused is still saved. Position only, and never past the played threshold:
  // nothing on this path may finish an episode. Read now, before the caller clears the
  // src; sent after the last stop's save, so ABS ends at this position, not that one.
  const saveScrubbed = useCallback((ep: Episode): Promise<void> => {
    const el = audioRef.current
    if (el && !isPlayed(el.currentTime, el.duration) && savedAtRef.current.get(ep.id) !== el.currentTime) {
      const position = el.currentTime
      const total = el.duration
      lastSettleRef.current = lastSettleRef.current.then(() => saveProgress(ep, position, total))
    }
    return lastSettleRef.current
  }, [saveProgress])

  // Attach audio event listeners once
  useEffect(() => {
    const el = audioRef.current
    if (!el) return
    const onTimeUpdate = () => {
      if (el.duration) {
        setProgress(el.currentTime / el.duration)
        setElapsed(el.currentTime)
      }
    }
    const onDurationChange = () => {
      if (startTimeRef.current > 0 && el.duration) {
        el.currentTime = startTimeRef.current
        startTimeRef.current = 0
      }
    }
    const onEnded = () => { setPlaying(false); setSleepTimerEnds(null); settleCurrent() }
    el.addEventListener('timeupdate', onTimeUpdate)
    el.addEventListener('durationchange', onDurationChange)
    el.addEventListener('ended', onEnded)
    return () => {
      el.removeEventListener('timeupdate', onTimeUpdate)
      el.removeEventListener('durationchange', onDurationChange)
      el.removeEventListener('ended', onEnded)
    }
  }, [settleCurrent])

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
      if (el && ep && el.duration) {
        saveProgress(ep, el.currentTime, el.duration)
        tracker.sync(el.currentTime, el.duration)
      }
    }, 30_000)
    return () => clearInterval(id)
  }, [playing, tracker, saveProgress])

  // Load episode into audio element without playing
  const select = useCallback((episode: Episode) => {
    const el = audioRef.current
    const prev = currentEpisodeRef.current
    el?.pause()
    if (prev && sessionRef.current) {
      // Switching away counts as a stop; reselecting the same episode never finishes it.
      settleCurrent(prev.id !== episode.id)
    } else if (prev) {
      saveScrubbed(prev)
    }
    if (el) el.src = ''
    startTimeRef.current = episode.startTime ?? 0
    setPlaying(false)
    setProgress(episode.startTime > 0 && episode.duration > 0 ? episode.startTime / episode.duration : 0)
    setElapsed(episode.startTime ?? 0)
    setSleepTimerEnds(null)
    currentEpisodeRef.current = episode
    setCurrentEpisode(episode)
  }, [settleCurrent, saveScrubbed])

  // Play the currently selected episode
  const play = useCallback(() => {
    const el = audioRef.current
    const ep = currentEpisodeRef.current
    if (!el || !ep) return
    const src = `/api/stream/${ep.podcast.itemId}/${ep.audioTrack.ino}`
    // Only reset src if we're loading a different episode
    if (!el.src.endsWith(ep.audioTrack.ino)) {
      el.src = src
      setProgress(0); setElapsed(0)
    }
    // One session per play: keep it if already playing, otherwise replace any left open
    // (the tracker drops an open session without closing it).
    if (!sessionRef.current || el.paused) {
      const prev = sessionRef.current
      const position = el.currentTime
      const total = el.duration
      sessionRef.current = (prev ? prev.then(() => tracker.close(position, total)) : Promise.resolve())
        .then(() => tracker.open(ep.podcast.itemId, ep.id))
    }
    // Before play(), inside the same gesture, so the audio context may start.
    // Never throws: playback goes ahead whatever happens to the chain.
    speech.start()
    el.play().then(() => setPlaying(true)).catch(console.error)
  }, [tracker, speech])

  const stop = useCallback(() => {
    audioRef.current?.pause()
    setPlaying(false)
    settleCurrent()
  }, [settleCurrent])

  // Stop and select nothing, saving the position but never finishing the episode
  const unload = useCallback(() => {
    audioRef.current?.pause()
    const ep = currentEpisodeRef.current
    const saved = ep && !sessionRef.current ? saveScrubbed(ep) : settleCurrent(false)
    clear()
    return saved
  }, [settleCurrent, saveScrubbed, clear])

  useEffect(() => {
    reloadUnprocessedRef.current = () => { unload().finally(() => location.reload()) }
  }, [unload])

  // Move to a place worked out from the one it is at and the length, all in seconds.
  const move = useCallback((placeFrom: (at: number, length: number) => number) => {
    const el = audioRef.current
    const ep = currentEpisodeRef.current
    if (el && el.duration) el.currentTime = placeFrom(el.currentTime, el.duration)
    else if (ep) {
      // Nothing loaded yet, as before the first play: start from there once it is.
      startTimeRef.current = placeFrom(startTimeRef.current, ep.duration)
      setProgress(ep.duration > 0 ? startTimeRef.current / ep.duration : 0)
      setElapsed(startTimeRef.current)
    }
  }, [])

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

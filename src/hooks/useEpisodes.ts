import { useEffect, useMemo, useState } from 'react'
import { EPISODES_RETRY_MS } from '../config/library'
import type { Episode, HistoryEntry, PodcastSummary } from '../types'
import { NO_ANSWER, okJson } from '../lib/okJson'
import { hidePending, releasePending, unplayed, withoutId } from '../lib/library'

export interface EpisodesState {
  episodes: Episode[]        // on the device and not finished, less any being finished or removed
  history: HistoryEntry[]    // listened to, no longer on the device
  podcasts: PodcastSummary[] // every show in the podcast libraries, on the device or not
  loading: boolean
  error: string | null
  refresh: () => void
  remove: (episode: Episode) => Promise<boolean>   // false when the delete failed; error then says so
  hide: (episode: Episode) => void     // the player is finishing it: keep it out of the list
  unhide: (episode: Episode) => void   // its delete never reached the server: bring its row back
  settle: (episode: Episode) => void   // its finish call has completed: refresh, then release it
}

export function useEpisodes(): EpisodesState {
  const [fetched, setFetched] = useState<Episode[]>([])
  // Ids being finished or removed. Hidden until a fetched list no longer holds them,
  // or their call has completed and the following list has landed.
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set())
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [podcasts, setPodcasts] = useState<PodcastSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)  // the last list asked for
  const [deleteFailed, setDeleteFailed] = useState(false)

  const episodes = useMemo(() => hidePending(fetched, pending), [fetched, pending])

  function fetchEpisodes(settled?: string) {
    setLoading(true)
    setFailed(false)
    fetch('/api/episodes')
      .then(okJson)
      .then((data: Episode[]) => {
        const list = unplayed(data)
        setFetched(list)
        setPending(prev => releasePending(prev, list, settled))
        setLoading(false)
      })
      .catch(() => {
        // No list landed: release the settled id rather than hide it forever.
        if (settled) setPending(prev => withoutId(prev, settled))
        setFailed(true)
        setLoading(false)
      })
    // History is extra: if it fails, the episode list still stands.
    fetch('/api/history')
      .then(okJson)
      .then((data: HistoryEntry[]) => setHistory(data))
      .catch(() => {})
    // So are the shows: if the list fails, the last one stands.
    fetch('/api/podcasts')
      .then(okJson)
      .then((data: PodcastSummary[]) => setPodcasts(data))
      .catch(() => {})
  }

  function hide(episode: Episode) {
    setPending(prev => new Set(prev).add(episode.id))
  }

  function unhide(episode: Episode) {
    setPending(prev => withoutId(prev, episode.id))
  }

  function settle(episode: Episode) {
    fetchEpisodes(episode.id)
  }

  async function remove(episode: Episode): Promise<boolean> {
    hide(episode)
    const ok = await fetch(`/api/episodes/${episode.podcast.itemId}/${episode.id}`, { method: 'DELETE' })
      .then(r => r.ok, () => false)
    // A failed delete leaves the episode on the server, so its row comes back.
    if (!ok) unhide(episode)
    setDeleteFailed(!ok)
    fetchEpisodes()
    return ok
  }

  useEffect(() => { fetchEpisodes() }, [])

  // After a power cut the page is up before ABS is. With no list there is nothing to
  // play, so keep asking until one lands.
  const failedEmpty = failed && fetched.length === 0
  useEffect(() => {
    if (!failedEmpty) return
    const id = setTimeout(() => fetchEpisodes(), EPISODES_RETRY_MS)
    return () => clearTimeout(id)
  }, [failedEmpty])

  /** As the panel opens: what went wrong in it last time is over. */
  function refresh() {
    setDeleteFailed(false)
    fetchEpisodes()
  }

  const error = deleteFailed ? 'Delete failed' : failed ? NO_ANSWER : null
  return { episodes, history, podcasts, loading, error, refresh, remove, hide, unhide, settle }
}

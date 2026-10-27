import { useEffect, useState } from 'react'
import type { Episode, HistoryEntry } from '../types'
import { unplayed } from '../lib/library'

export interface EpisodesState {
  episodes: Episode[]        // on the device and not finished
  history: HistoryEntry[]    // listened to, no longer on the device
  loading: boolean
  error: string | null
  refresh: () => void
  remove: (episode: Episode) => Promise<void>
}

export function useEpisodes(): EpisodesState {
  const [episodes, setEpisodes] = useState<Episode[]>([])
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  function fetchEpisodes() {
    setLoading(true)
    setError(null)
    fetch('/api/episodes')
      .then(r => { if (!r.ok) throw new Error(r.statusText); return r.json() })
      .then((data: Episode[]) => { setEpisodes(unplayed(data)); setLoading(false) })
      .catch((e: Error) => { setError(e.message); setLoading(false) })
    // History is extra: if it fails, the episode list still stands.
    fetch('/api/history')
      .then(r => { if (!r.ok) throw new Error(r.statusText); return r.json() })
      .then((data: HistoryEntry[]) => setHistory(data))
      .catch(() => {})
  }

  async function remove(episode: Episode) {
    await fetch(`/api/episodes/${episode.podcast.itemId}/${episode.id}`, { method: 'DELETE' }).catch(() => {})
    fetchEpisodes()
  }

  useEffect(() => { fetchEpisodes() }, [])

  return { episodes, history, loading, error, refresh: fetchEpisodes, remove }
}

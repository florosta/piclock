import type { Express } from 'express'
import { SWEEP_MS } from '../src/config/library.ts'
import { buildHistory, isSweepCandidate } from '../src/lib/library.ts'
import type { Episode, ListenSession, LiveSession } from '../src/types.ts'

export type Abs = {
  base: string
  headers: (extra?: Record<string, string>) => Record<string, string>
}

type FetchFn = typeof fetch

const JSON_HEADERS = { 'Content-Type': 'application/json' }

const PLAY_BODY = {
  deviceInfo: { clientName: 'piclock', deviceId: 'piclock' },
  forceDirectPlay: true,
  mediaPlayer: 'html5',
  supportedMimeTypes: ['audio/mpeg', 'audio/mp4', 'audio/aac'],
}

export async function loadEpisodes(abs: Abs): Promise<Episode[]> {
  const [libRes, meRes] = await Promise.all([
    fetch(`${abs.base}/api/libraries`, { headers: abs.headers() }),
    fetch(`${abs.base}/api/me`, { headers: abs.headers() }),
  ])
  const { libraries } = await libRes.json() as { libraries: { id: string; mediaType: string }[] }
  const me = await meRes.json() as {
    mediaProgress?: { episodeId?: string; currentTime: number; isFinished: boolean; lastUpdate?: number }[]
  }

  const progressByEpisode = new Map(
    (me.mediaProgress ?? [])
      .filter(p => p.episodeId)
      .map(p => [p.episodeId!, p]),
  )

  const episodes: Episode[] = []
  for (const lib of libraries.filter(l => l.mediaType === 'podcast')) {
    const itemsRes = await fetch(`${abs.base}/api/libraries/${lib.id}/items`, { headers: abs.headers() })
    const { results } = await itemsRes.json() as { results: { id: string }[] }

    for (const item of results) {
      const detail = await fetch(`${abs.base}/api/items/${item.id}?expanded=1`, { headers: abs.headers() })
      const data = await detail.json() as {
        id: string
        media: {
          metadata: { title: string; imageUrl: string }
          episodes: { id: string; title: string; duration: number; publishedAt: number; audioTrack: { ino: string } }[]
        }
      }
      for (const ep of data.media.episodes) {
        const prog = progressByEpisode.get(ep.id)
        episodes.push({
          ...ep,
          startTime: prog && !prog.isFinished ? (prog.currentTime ?? 0) : 0,
          isFinished: prog?.isFinished ?? false,
          lastUpdate: prog?.lastUpdate ?? 0,
          podcast: { title: data.media.metadata.title, itemId: data.id, coverUrl: data.media.metadata.imageUrl },
        })
      }
    }
  }
  episodes.sort((a, b) => b.publishedAt - a.publishedAt)
  return episodes
}

// ABS answers a hard delete with the whole podcast item, which includes the
// feed URL and its auth token. The body is never read, logged or returned.
export async function cleanupEpisode(
  abs: Abs, itemId: string, episodeId: string, fetchFn: FetchFn = fetch,
): Promise<{ ok: boolean }> {
  try {
    const res = await fetchFn(`${abs.base}/api/podcasts/${itemId}/episode/${episodeId}?hard=1`, {
      method: 'DELETE',
      headers: abs.headers(),
    })
    await res.body?.cancel().catch(() => {})
    return { ok: res.ok || res.status === 404 }
  } catch {
    return { ok: false }
  }
}

export async function finishEpisode(
  abs: Abs, itemId: string, episodeId: string, duration: number, fetchFn: FetchFn = fetch,
): Promise<{ ok: boolean }> {
  try {
    await fetchFn(`${abs.base}/api/me/progress/${itemId}/${episodeId}`, {
      method: 'PATCH',
      headers: abs.headers(JSON_HEADERS),
      body: JSON.stringify({ currentTime: duration, duration, progress: 1, isFinished: true }),
    })
  } catch {
    // a failed PATCH must not stop the cleanup
  }
  return cleanupEpisode(abs, itemId, episodeId, fetchFn)
}

const postJson = (abs: Abs, path: string, body: unknown) =>
  fetch(`${abs.base}${path}`, { method: 'POST', headers: abs.headers(JSON_HEADERS), body: JSON.stringify(body) })

export function registerLibrary(app: Express, abs: Abs): void {
  let live: (LiveSession & { sessionId: string }) | null = null

  app.post('/api/listen/open', async (req, res) => {
    const { itemId, episodeId } = req.body ?? {}
    if (typeof itemId !== 'string' || typeof episodeId !== 'string') return res.status(400).json({ ok: false })
    try {
      const r = await postJson(abs, `/api/items/${itemId}/play/${episodeId}`, PLAY_BODY)
      if (!r.ok) return res.status(502).json({ ok: false })
      const { id } = await r.json() as { id?: string }
      if (typeof id !== 'string') return res.status(502).json({ ok: false })
      live = { sessionId: id, episodeId, lastSync: Date.now() }
      res.json({ sessionId: id })
    } catch {
      res.status(502).json({ ok: false })
    }
  })

  app.post('/api/listen/sync', async (req, res) => {
    const { sessionId, currentTime, timeListened, duration } = req.body ?? {}
    if (typeof sessionId !== 'string') return res.status(400).json({ ok: false })
    try {
      const r = await postJson(abs, `/api/session/${sessionId}/sync`, { currentTime, timeListened, duration })
      if (r.ok && live?.sessionId === sessionId) live = { ...live, lastSync: Date.now() }
      res.status(r.ok ? 200 : 502).json({ ok: r.ok })
    } catch {
      res.status(502).json({ ok: false })
    }
  })

  app.post('/api/listen/close', async (req, res) => {
    const { sessionId, currentTime, timeListened } = req.body ?? {}
    if (typeof sessionId !== 'string') return res.status(400).json({ ok: false })
    if (live?.sessionId === sessionId) live = null
    try {
      const r = await postJson(abs, `/api/session/${sessionId}/close`, { currentTime, timeListened })
      res.status(r.ok ? 200 : 502).json({ ok: r.ok })
    } catch {
      res.status(502).json({ ok: false })
    }
  })

  app.delete('/api/episodes/:itemId/:episodeId', async (req, res) => {
    const result = await cleanupEpisode(abs, req.params.itemId, req.params.episodeId)
    res.status(result.ok ? 200 : 502).json(result)
  })

  app.post('/api/episodes/:itemId/:episodeId/finish', async (req, res) => {
    const duration = Number(req.body?.duration)
    if (!Number.isFinite(duration) || duration <= 0) return res.status(400).json({ ok: false })
    const result = await finishEpisode(abs, req.params.itemId, req.params.episodeId, duration)
    res.status(result.ok ? 200 : 502).json(result)
  })

  app.get('/api/history', async (_req, res) => {
    try {
      const [sessionsRes, episodes] = await Promise.all([
        fetch(`${abs.base}/api/me/listening-sessions?itemsPerPage=500`, { headers: abs.headers() }),
        loadEpisodes(abs),
      ])
      const { sessions } = await sessionsRes.json() as { sessions?: ListenSession[] }
      const onDevice = new Set(episodes.map(ep => ep.id))
      res.json(buildHistory(sessions ?? [], onDevice))
    } catch {
      res.status(502).json({ ok: false })
    }
  })

  // Only deletes when SWEEP_DELETE=1; otherwise it just says what it would do.
  const sweep = async () => {
    try {
      const now = Date.now()
      const episodes = await loadEpisodes(abs)
      const candidates = episodes.filter(ep => isSweepCandidate(ep, live, now))
      if (candidates.length === 0) return
      if (process.env.SWEEP_DELETE !== '1') {
        console.log(`[sweep] would delete: ${candidates.map(ep => ep.title).join('; ')}`)
        return
      }
      for (const ep of candidates) await cleanupEpisode(abs, ep.podcast.itemId, ep.id)
    } catch (err) {
      console.log(`[sweep] skipped: ${err instanceof Error ? err.message : 'error'}`)
    }
  }
  setInterval(sweep, SWEEP_MS)
}

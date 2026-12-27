import type { Express } from 'express'
import { SWEEP_MS, LIVE_SESSION_MS } from '../src/config/library.ts'
import { buildHistory, isSweepCandidate } from '../src/lib/library.ts'
import type { Episode, ListenSession, LiveSession, PodcastSummary } from '../src/types.ts'
import { errorText } from './errorText.ts'

export type Abs = {
  base: string
  headers: (extra?: Record<string, string>) => Record<string, string>
}

type FetchFn = typeof fetch

// Every id that goes into an ABS URL is one path segment, never a path.
export const seg = encodeURIComponent

// `.` and `..` survive seg unchanged and would still walk the ABS path, so every
// route that takes an id refuses them (400, no ABS call).
export const isSafeId = (id: unknown): id is string => typeof id === 'string' && id !== '.' && id !== '..'

export const sessionUrl = (abs: Abs, sessionId: string, action: 'sync' | 'close') =>
  `${abs.base}/api/session/${seg(sessionId)}/${action}`

const JSON_HEADERS = { 'Content-Type': 'application/json' }

const PLAY_BODY = {
  deviceInfo: { clientName: 'piclock', deviceId: 'piclock' },
  forceDirectPlay: true,
  mediaPlayer: 'html5',
  supportedMimeTypes: ['audio/mpeg', 'audio/mp4', 'audio/aac'],
}

// A non-ok answer throws rather than parsing as data; the error carries the
// status only, never the body.
export async function getJson<T>(abs: Abs, path: string): Promise<T> {
  const res = await fetch(`${abs.base}${path}`, { headers: abs.headers() })
  if (!res.ok) {
    await res.body?.cancel().catch(() => {})
    throw new Error(`ABS answered ${res.status}`)
  }
  try {
    return await res.json() as T
  } catch {
    // The parse error quotes the start of the body; the status alone goes on.
    throw new Error(`ABS answered ${res.status} with unreadable JSON`)
  }
}

export async function loadEpisodes(abs: Abs): Promise<Episode[]> {
  const [{ libraries }, me] = await Promise.all([
    getJson<{ libraries: { id: string; mediaType: string }[] }>(abs, '/api/libraries'),
    getJson<{
      mediaProgress?: { episodeId?: string; currentTime: number; isFinished: boolean; lastUpdate?: number }[]
    }>(abs, '/api/me'),
  ])

  const progressByEpisode = new Map(
    (me.mediaProgress ?? [])
      .filter(p => p.episodeId)
      .map(p => [p.episodeId!, p]),
  )

  const episodes: Episode[] = []
  for (const lib of libraries.filter(l => l.mediaType === 'podcast')) {
    const { results } = await getJson<{ results: { id: string }[] }>(abs, `/api/libraries/${lib.id}/items`)

    for (const item of results) {
      const data = await getJson<{
        id: string
        media: {
          metadata: { title: string; imageUrl: string }
          episodes: { id: string; title: string; duration: number; publishedAt: number; audioTrack: { ino: string } }[]
        }
      }>(abs, `/api/items/${item.id}?expanded=1`)
      for (const ep of data.media.episodes) {
        const prog = progressByEpisode.get(ep.id)
        // Exactly the Episode fields: the raw ABS episode carries enclosure URLs and file paths.
        episodes.push({
          id: ep.id,
          title: ep.title,
          duration: ep.duration,
          publishedAt: ep.publishedAt,
          audioTrack: { ino: ep.audioTrack.ino },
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

// Every show in the podcast libraries, from the two list endpoints only: an item in
// the list already carries its title and cover. An item also carries the private
// feed URL and its token, so exactly three fields are picked and nothing else is
// passed on.
export async function loadPodcasts(abs: Abs): Promise<PodcastSummary[]> {
  const { libraries } = await getJson<{ libraries?: { id: unknown; mediaType: string }[] }>(abs, '/api/libraries')
  // An answer of the wrong shape is a failure, not an empty library: the route 502s.
  if (!Array.isArray(libraries)) throw new Error('ABS library list had no libraries')
  const podcasts: PodcastSummary[] = []
  for (const lib of libraries.filter(l => l.mediaType === 'podcast')) {
    if (!isSafeId(lib.id)) continue
    const { results } = await getJson<{
      results?: { id?: unknown; media?: { metadata?: { title?: unknown; imageUrl?: unknown } } }[]
    }>(abs, `/api/libraries/${seg(lib.id)}/items`)
    if (!Array.isArray(results)) throw new Error('ABS items list had no results')
    for (const item of results) {
      if (typeof item.id !== 'string') continue
      const { title, imageUrl } = item.media?.metadata ?? {}
      podcasts.push({
        itemId: item.id,
        title: typeof title === 'string' ? title : '',
        coverUrl: typeof imageUrl === 'string' ? imageUrl : '',
      })
    }
  }
  return podcasts
}

// ABS answers a hard delete with the whole podcast item, which includes the
// feed URL and its auth token. The body is never read, logged or returned.
export async function cleanupEpisode(
  abs: Abs, itemId: string, episodeId: string, fetchFn: FetchFn = fetch,
): Promise<{ ok: boolean }> {
  try {
    const res = await fetchFn(`${abs.base}/api/podcasts/${seg(itemId)}/episode/${seg(episodeId)}?hard=1`, {
      method: 'DELETE',
      headers: abs.headers(),
    })
    await res.body?.cancel().catch(() => {})
    return { ok: res.ok || res.status === 404 }
  } catch {
    return { ok: false }
  }
}

// A failed PATCH must not stop the cleanup, but it is logged (status code only)
// so an episode deleted without being marked finished can be traced.
export async function finishEpisode(
  abs: Abs, itemId: string, episodeId: string, duration: number,
  fetchFn: FetchFn = fetch, log: (message: string) => void = console.log,
): Promise<{ ok: boolean }> {
  try {
    const res = await fetchFn(`${abs.base}/api/me/progress/${seg(itemId)}/${seg(episodeId)}`, {
      method: 'PATCH',
      headers: abs.headers(JSON_HEADERS),
      body: JSON.stringify({ currentTime: duration, duration, progress: 1, isFinished: true }),
    })
    if (!res.ok) log(`[finish] progress PATCH for episode ${seg(episodeId)} answered ${res.status}`)
  } catch {
    log(`[finish] progress PATCH for episode ${seg(episodeId)} got no answer`)
  }
  return cleanupEpisode(abs, itemId, episodeId, fetchFn)
}

const postJson = (abs: Abs, url: string, body: unknown) =>
  fetch(url, { method: 'POST', headers: abs.headers(JSON_HEADERS), body: JSON.stringify(body) })

// Runs a sweep pass every SWEEP_MS, never two at once.
const startSweepTimer = (deps: SweepDeps): void => {
  let running = false
  setInterval(async () => {
    if (running) return
    running = true
    try {
      await runSweepPass(deps)
    } finally {
      running = false
    }
  }, SWEEP_MS)
}

// Must be called before the /api/abs-progress route is registered.
export function registerLibrary(
  app: Express, abs: Abs, startSweep: (deps: SweepDeps) => void = startSweepTimer,
): void {
  let live: (LiveSession & { sessionId: string }) | null = null
  // Survives a server restart in a way `live` cannot: any sync at all counts.
  let lastSyncAt = 0

  // The 30-second position PATCH is a playback signal too, even if /open failed.
  app.use('/api/abs-progress', (_req, _res, next) => { lastSyncAt = Date.now(); next() })

  app.post('/api/listen/open', async (req, res) => {
    const { itemId, episodeId } = req.body ?? {}
    if (!isSafeId(itemId) || !isSafeId(episodeId)) return res.status(400).json({ ok: false })
    try {
      const r = await postJson(abs, `${abs.base}/api/items/${seg(itemId)}/play/${seg(episodeId)}`, PLAY_BODY)
      if (!r.ok) return res.status(502).json({ ok: false })
      const { id } = await r.json() as { id?: string }
      if (typeof id !== 'string') return res.status(502).json({ ok: false })
      live = { sessionId: id, episodeId, lastSync: Date.now() }
      lastSyncAt = Date.now()
      res.json({ sessionId: id })
    } catch {
      res.status(502).json({ ok: false })
    }
  })

  app.post('/api/listen/sync', async (req, res) => {
    const { sessionId, currentTime, timeListened, duration } = req.body ?? {}
    if (!isSafeId(sessionId)) return res.status(400).json({ ok: false })
    lastSyncAt = Date.now()
    try {
      const r = await postJson(abs, sessionUrl(abs, sessionId, 'sync'), { currentTime, timeListened, duration })
      if (r.ok && live?.sessionId === sessionId) live = { ...live, lastSync: Date.now() }
      res.status(r.ok ? 200 : 502).json({ ok: r.ok })
    } catch {
      res.status(502).json({ ok: false })
    }
  })

  app.post('/api/listen/close', async (req, res) => {
    const { sessionId, currentTime, timeListened, duration } = req.body ?? {}
    if (!isSafeId(sessionId)) return res.status(400).json({ ok: false })
    if (live?.sessionId === sessionId) live = null
    try {
      const r = await postJson(abs, sessionUrl(abs, sessionId, 'close'), { currentTime, timeListened, duration })
      res.status(r.ok ? 200 : 502).json({ ok: r.ok })
    } catch {
      res.status(502).json({ ok: false })
    }
  })

  app.delete('/api/episodes/:itemId/:episodeId', async (req, res) => {
    if (!isSafeId(req.params.itemId) || !isSafeId(req.params.episodeId)) return res.status(400).json({ ok: false })
    const result = await cleanupEpisode(abs, req.params.itemId, req.params.episodeId)
    res.status(result.ok ? 200 : 502).json(result)
  })

  app.post('/api/episodes/:itemId/:episodeId/finish', async (req, res) => {
    if (!isSafeId(req.params.itemId) || !isSafeId(req.params.episodeId)) return res.status(400).json({ ok: false })
    const duration = Number(req.body?.duration)
    if (!Number.isFinite(duration) || duration <= 0) return res.status(400).json({ ok: false })
    const result = await finishEpisode(abs, req.params.itemId, req.params.episodeId, duration)
    res.status(result.ok ? 200 : 502).json(result)
  })

  app.get('/api/history', async (_req, res) => {
    try {
      // A non-ok answer throws in getJson rather than reading as an empty history;
      // the client keeps what it has.
      const [{ sessions }, episodes] = await Promise.all([
        getJson<{ sessions?: ListenSession[] }>(abs, '/api/me/listening-sessions?itemsPerPage=500'),
        loadEpisodes(abs),
      ])
      const onDevice = new Set(episodes.map(ep => ep.id))
      res.json(buildHistory(sessions ?? [], onDevice))
    } catch {
      res.status(502).json({ ok: false })
    }
  })

  // A failed ABS answer is a 502, never an empty list: the client keeps what it has.
  app.get('/api/podcasts', async (_req, res) => {
    try {
      res.json(await loadPodcasts(abs))
    } catch {
      res.status(502).json({ ok: false })
    }
  })

  startSweep({
    loadEpisodes: () => loadEpisodes(abs),
    cleanupEpisode: (itemId, episodeId) => cleanupEpisode(abs, itemId, episodeId),
    getLive: () => live,
    getLastSyncAt: () => lastSyncAt,
    now: Date.now,
    deleteEnabled: process.env.SWEEP_DELETE === '1',
    log: console.log,
  })
}

export type SweepDeps = {
  loadEpisodes: () => Promise<Episode[]>
  cleanupEpisode: (itemId: string, episodeId: string) => Promise<{ ok: boolean }>
  getLive: () => LiveSession | null
  getLastSyncAt: () => number
  now: () => number
  deleteEnabled: boolean
  log: (message: string) => void
}

// Deletes only when deleteEnabled; otherwise just says what it would do.
// Playback state is re-checked before every delete, not once per pass.
export async function runSweepPass(deps: SweepDeps): Promise<void> {
  const playbackActive = () => deps.now() - deps.getLastSyncAt() <= LIVE_SESSION_MS
  try {
    if (playbackActive()) return deps.log('sweep skipped: playback active')
    const episodes = await deps.loadEpisodes()
    const candidates = episodes.filter(ep => isSweepCandidate(ep, deps.getLive(), deps.now()))
    if (candidates.length === 0) return
    if (!deps.deleteEnabled) {
      return deps.log(`[sweep] would delete: ${candidates.map(ep => ep.title).join('; ')}`)
    }
    const deleted: string[] = []
    const failed: string[] = []
    for (const ep of candidates) {
      if (playbackActive()) { deps.log('sweep skipped: playback active'); break }
      if (!isSweepCandidate(ep, deps.getLive(), deps.now())) continue
      const { ok } = await deps.cleanupEpisode(ep.podcast.itemId, ep.id)
      ;(ok ? deleted : failed).push(ep.title)
    }
    if (deleted.length) deps.log(`[sweep] deleted: ${deleted.join('; ')}`)
    if (failed.length) deps.log(`[sweep] cleanup failed: ${failed.join('; ')}`)
  } catch (err) {
    deps.log(`[sweep] skipped: ${errorText(err)}`)
  }
}

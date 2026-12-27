import { TRACKER_TIMEOUT_MS } from '../config/library.ts'

type Post = (path: string, body: unknown, signal?: AbortSignal) => Promise<{ ok: boolean; json: () => Promise<any> }>

// A session problem must never interrupt playback, so nothing here throws or rejects.
// Every post carries its own timeout signal: operations run one at a time, so a
// request that never answers would otherwise hold up every close after it.
export function createListenTracker(
  post: Post,
  now: () => number = Date.now,
  timeout: () => AbortSignal = () => AbortSignal.timeout(TRACKER_TIMEOUT_MS),
) {
  let sessionId: string | null = null
  let lastAt = now()

  // One operation at a time, in call order: a close cannot run before the open it
  // follows has its session id (or that session is left open on ABS), and an open
  // cannot replace the session id of a close still in flight.
  let queue: Promise<void> = Promise.resolve()
  const serialize = (op: () => Promise<void>): Promise<void> => {
    queue = queue.then(op).catch(() => {})
    return queue
  }

  const report = (path: '/api/listen/sync' | '/api/listen/close', position?: number, duration?: number) =>
    serialize(async () => {
      if (!sessionId) return
      const id = sessionId
      const at = now()
      const timeListened = Math.max(0, Math.floor((at - lastAt) / 1000))
      if (path === '/api/listen/close') sessionId = null
      try {
        const place = position === undefined ? {} : { currentTime: position, duration, timeListened }
        const res = await post(path, { sessionId: id, ...place }, timeout())
        // A failed post leaves the clock alone, so the next report carries these seconds too.
        if (res.ok) lastAt = at
      } catch {
        // swallowed on purpose
      }
    })

  return {
    open: (itemId: string, episodeId: string): Promise<void> =>
      serialize(async () => {
        sessionId = null
        try {
          const res = await post('/api/listen/open', { itemId, episodeId }, timeout())
          if (!res.ok) return
          const body = await res.json()
          if (typeof body?.sessionId !== 'string') return
          sessionId = body.sessionId
          lastAt = now()
        } catch {
          sessionId = null
        }
      }),
    sync: (position: number, duration: number): Promise<void> => report('/api/listen/sync', position, duration),
    // With no place, ABS only ends the session. With one, it saves it as the episode's.
    close: (position?: number, duration?: number): Promise<void> => report('/api/listen/close', position, duration),
  }
}

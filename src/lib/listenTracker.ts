type Post = (path: string, body: unknown) => Promise<{ ok: boolean; json: () => Promise<any> }>

// A session problem must never interrupt playback, so nothing here throws or rejects.
export function createListenTracker(post: Post, now: () => number = Date.now) {
  let sessionId: string | null = null
  let lastAt = now()

  const report = async (path: '/api/listen/sync' | '/api/listen/close', position: number, duration: number) => {
    if (!sessionId) return
    const id = sessionId
    const at = now()
    const timeListened = Math.max(0, Math.floor((at - lastAt) / 1000))
    lastAt = at
    if (path === '/api/listen/close') sessionId = null
    try {
      await post(path, { sessionId: id, currentTime: position, duration, timeListened })
    } catch {
      // swallowed on purpose
    }
  }

  return {
    async open(itemId: string, episodeId: string): Promise<void> {
      sessionId = null
      try {
        const res = await post('/api/listen/open', { itemId, episodeId })
        if (!res.ok) return
        const body = await res.json()
        if (typeof body?.sessionId !== 'string') return
        sessionId = body.sessionId
        lastAt = now()
      } catch {
        sessionId = null
      }
    },
    sync: (position: number, duration: number): Promise<void> => report('/api/listen/sync', position, duration),
    close: (position: number, duration: number): Promise<void> => report('/api/listen/close', position, duration),
  }
}

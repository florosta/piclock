/** By event name; each is given the event's data. `open` has none: it is each (re)connection. */
type Handlers = Record<string, (data: any) => void>

type Stream = Pick<EventSource, 'addEventListener' | 'removeEventListener' | 'close'>

/**
 * The server's event stream (/api/events), shared by whatever on the page listens: a browser
 * allows a server about six connections at once, over all its tabs. It opens with the first
 * listener and closes with the last.
 */
export function createServerEvents(open: () => Stream) {
  let stream: Stream | null = null
  let listening = 0

  /** Returns what stops listening. */
  return function listen(handlers: Handlers): () => void {
    const source = stream ??= open()
    listening++
    const wired = Object.entries(handlers).map(([type, handle]) =>
      [type, (e: Event) => handle('data' in e ? JSON.parse(e.data as string) : undefined)] as const)
    wired.forEach(([type, hear]) => source.addEventListener(type, hear))

    return () => {
      wired.forEach(([type, hear]) => source.removeEventListener(type, hear))
      if (--listening > 0) return
      source.close()
      stream = null
    }
  }
}

export const listenToServer = createServerEvents(() => new EventSource('/api/events'))

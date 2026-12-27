type Events = DocumentEventMap & WindowEventMap
type Handlers = { [Type in keyof Events]?: (e: Events[Type]) => void }

/** Adds listeners, by event name. Returns what takes them away again. */
export function listen(target: EventTarget, handlers: Handlers, options?: AddEventListenerOptions): () => void {
  const wired = Object.entries(handlers) as [string, EventListener][]
  wired.forEach(([type, hear]) => target.addEventListener(type, hear, options))
  return () => wired.forEach(([type, hear]) => target.removeEventListener(type, hear, options))
}

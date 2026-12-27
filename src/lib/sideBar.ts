// When the side bar is open: tapped or woken open until left alone, and always while playing.

export interface Bar {
  opened: boolean   // by a tap, waking, or playing having stopped
  playing: boolean
  held: boolean     // a finger is on the screen
}

export type BarEvent = 'tap' | 'wake' | 'down' | 'up' | 'play' | 'stop' | 'idle'

export function barAfter(bar: Bar, event: BarEvent): Bar {
  switch (event) {
    case 'tap': return bar.playing ? bar : { ...bar, opened: !bar.opened }
    case 'wake': return { ...bar, opened: true }
    case 'down': return { ...bar, held: true }
    case 'up': return { ...bar, held: false }
    case 'play': return { ...bar, playing: true }
    case 'stop': return { ...bar, playing: false, opened: bar.opened || bar.playing }
    case 'idle': return barCloses(bar) ? { ...bar, opened: false } : bar
  }
}

/** Still is the face asleep at night: the time is all there is, podcast or not. */
export function barOpen(bar: Bar, still: boolean): boolean {
  return !still && (bar.playing || bar.opened)
}

/** Whether the time to close should be running. */
export function barCloses(bar: Bar): boolean {
  return bar.opened && !bar.playing && !bar.held
}

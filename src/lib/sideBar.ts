// When the side bar is open: tapped or woken open until left alone, and always while playing or
// beside a panel.

export type Panel = 'episodes' | 'alarms' | 'house' | 'settings'

/** The panel to show once a panel's key is pressed: the open one's own key closes it. */
export function panelAfter(open: Panel | null, key: Panel): Panel | null {
  return key === open ? null : key
}

export interface Bar {
  opened: boolean   // by a tap, waking, or playing having stopped or a panel closed
  playing: boolean
  panel: boolean    // one is open beside it
  fingers: number   // on the screen
}

/** `down` is a first finger, and `join` each one more: a lift that was missed counts no longer. */
export type BarEvent = 'tap' | 'wake' | 'down' | 'join' | 'up' | 'play' | 'stop' | 'panel' | 'panelGone' | 'idle'

export function barAfter(bar: Bar, event: BarEvent): Bar {
  switch (event) {
    case 'tap': return bar.playing || bar.panel ? bar : { ...bar, opened: !bar.opened }
    case 'wake': return { ...bar, opened: true }
    case 'down': return { ...bar, fingers: 1 }
    case 'join': return { ...bar, fingers: bar.fingers + 1 }
    case 'up': return { ...bar, fingers: Math.max(0, bar.fingers - 1) }
    case 'play': return { ...bar, playing: true }
    case 'stop': return { ...bar, playing: false, opened: bar.opened || bar.playing }
    case 'panel': return { ...bar, panel: true }
    case 'panelGone': return { ...bar, panel: false, opened: true }
    case 'idle': return barCloses(bar) ? { ...bar, opened: false } : bar
  }
}

/** Still is the face asleep at night: the time is all there is, podcast or not, once no panel is open. */
export function barOpen(bar: Bar, still: boolean): boolean {
  return bar.panel || (!still && (bar.playing || bar.opened))
}

/** Whether the time to close should be running. */
export function barCloses(bar: Bar): boolean {
  return bar.opened && !bar.playing && !bar.panel && bar.fingers === 0
}

/** How full the podcast's controls are, 0 to 1. Playing stops when they are full; paused, they are. */
export function stopFill({ playing, sleepTimer, timerLength, elapsed, duration }: {
  playing: boolean
  sleepTimer: number | null  // seconds left; null with no timer
  timerLength: number
  elapsed: number
  duration: number
}): number {
  if (!playing) return 1
  const [gone, whole] = sleepTimer === null ? [elapsed, duration] : [timerLength - sleepTimer, timerLength]
  return whole > 0 ? Math.max(0, Math.min(1, gone / whole)) : 0
}

/** A place in an episode, or its length: "24:48", and "102:10" past the hour. */
export function placeText(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** The alarm key, from nextAlarmLabel's "07:30" or "Tue 07:30": what it shows, and what it is called. */
export function alarmText(next: string | null): { time: string; day: string | null; label: string } {
  // En dashes, as they are as wide as digits.
  if (next === null) return { time: '––:––', day: null, label: 'Alarms, none set' }
  const [time, day = null] = next.split(' ').reverse()
  const on = day ? `on ${DAYS.find(name => name.startsWith(day))} ` : ''
  return { time, day, label: `Alarms, next ${on}at ${time}` }
}

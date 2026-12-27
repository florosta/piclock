import { LONG_DAY_NAMES } from './alarms.ts'

// When the side bar is open: tapped, swiped or woken open until left alone, and always while playing
// or beside a panel.

export type Panel = 'episodes' | 'alarms' | 'house' | 'settings'

/** The panel to show once a panel's key is pressed: the open one's own key closes it. */
export function panelAfter(open: Panel | null, key: Panel): Panel | null {
  return key === open ? null : key
}

export interface Bar {
  opened: boolean   // by a tap, a swipe, waking, or playing having stopped or a panel closed
  playing: boolean
  panel: boolean    // one is open beside it
  fingers: number   // on the screen
}

/** `show` and `hide` are swipes. `down` is a first finger, and `join` each one more: a lift that was missed counts no longer. */
export type BarEvent = 'tap' | 'show' | 'hide' | 'wake' | 'down' | 'join' | 'up' | 'play' | 'stop' | 'panel' | 'panelGone' | 'idle'

export function barAfter(bar: Bar, event: BarEvent): Bar {
  switch (event) {
    case 'tap': return barAfter(bar, bar.opened ? 'hide' : 'show')
    case 'show':
    case 'hide': return bar.playing || bar.panel ? bar : { ...bar, opened: event === 'show' }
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

/**
 * The podcast's controls, as shares of their width from the left: solid up to the place in the
 * episode, then pale over what will play, and fainter over what will not. Playing, that is up to
 * where the sleep timer stops it; paused, none of it.
 */
export function controlsFill({ playing, sleepTimer, elapsed, duration }: {
  playing: boolean
  sleepTimer: number | null  // seconds left; null with no timer
  elapsed: number
  duration: number
}): { fill: number; paleTo: number } {
  if (!(duration > 0)) return { fill: 0, paleTo: playing ? 1 : 0 }
  const share = (seconds: number) => Math.max(0, Math.min(1, seconds / duration))
  const fill = share(elapsed)
  if (!playing) return { fill, paleTo: fill }
  return { fill, paleTo: sleepTimer === null ? 1 : share(elapsed + sleepTimer) }
}

/** A place in an episode, or its length: "24:48", and "102:10" past the hour. */
export function placeText(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

/**
 * The alarm key, from nextAlarmLabel's "07:30" or "Tue 07:30": what it shows, and what it is called.
 * Null is none; undefined is not known yet.
 */
export function alarmText(next: string | null | undefined): { time: string; day: string | null; label: string } {
  if (next === undefined) return { time: '', day: null, label: 'Alarms' }
  // En dashes, as they are as wide as digits.
  if (next === null) return { time: '––:––', day: null, label: 'Alarms, none set' }
  const [time, day = null] = next.split(' ').reverse()
  const on = day ? `on ${LONG_DAY_NAMES.find(name => name.startsWith(day))} ` : ''
  return { time, day, label: `Alarms, next ${on}at ${time}` }
}

export interface Alarm {
  id: string
  time: string      // "07:30"
  days: number[]    // 0=Sun..6=Sat; empty = one-off
  enabled: boolean
}

export interface Episode {
  id: string
  title: string
  duration: number       // seconds
  publishedAt: number    // ms timestamp
  startTime: number      // seconds — ABS saved position; 0 if not started or finished
  isFinished: boolean
  lastUpdate: number     // ms — ABS progress last update; 0 if none
  audioTrack: { ino: string }
  podcast: {
    title: string
    itemId: string
    coverUrl: string
  }
}

export interface ListenSession {
  libraryItemId: string
  episodeId: string
  displayTitle: string
  displayAuthor: string
  currentTime: number
  duration: number
  timeListening: number
  updatedAt: number
}

export interface HistoryEntry {
  itemId: string
  episodeId: string
  title: string
  show: string
  outcome: 'played' | 'stopped'
  fraction: number
  listenedAt: number
}

export interface LiveSession {
  episodeId: string
  lastSync: number
}

// A show in the podcast libraries, whether or not any of its episodes are on the device.
export interface PodcastSummary {
  itemId: string      // the ABS library item id
  title: string
  coverUrl: string
}

// A show as the picker's podcast level lists it.
export interface PodcastRow extends PodcastSummary {
  unplayed: number        // on-device episodes not finished
  inProgress: boolean     // any of them started
  progress: number        // 0..1: its most recently touched in-progress episode's; 0 if none
  lastActivity: number    // ms: newest lastUpdate of its episodes or listenedAt of its history; 0 if none
  hasSelected: boolean    // the selected episode is one of its own
}

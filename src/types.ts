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

import { PLAYED_THRESHOLD, LIVE_SESSION_MS, HISTORY_LIMIT, RECENT_MS } from '../config/library.ts'
import type { Episode, ListenSession, HistoryEntry, LiveSession, PodcastRow, PodcastSummary } from '../types.ts'

export function isPlayed(position: number, duration: number): boolean {
  if (!Number.isFinite(position) || !Number.isFinite(duration)) return false
  if (duration <= 0 || position < 0) return false
  return position / duration >= PLAYED_THRESHOLD
}

// The progress a position-only save reports. Never at or past the played threshold:
// ABS may mark an episode finished by itself on progress 1, and only the finish
// route may finish one. The position itself is saved as it is.
const BELOW_PLAYED = PLAYED_THRESHOLD - 0.01

export function savedProgress(position: number, duration: number): number {
  return isPlayed(position, duration) ? BELOW_PLAYED : position / duration
}

export function episodeState(ep: Episode): 'new' | 'inProgress' {
  return ep.startTime > 0 ? 'inProgress' : 'new'
}

export function unplayed(episodes: Episode[]): Episode[] {
  return episodes.filter(ep => !ep.isFinished)
}

const maxBy = <T>(items: T[], key: (item: T) => number): T | undefined =>
  items.reduce<T | undefined>((best, item) => (best === undefined || key(item) > key(best) ? item : best), undefined)

export function pickDefaultEpisode(candidates: Episode[], now: number): Episode | null {
  const inProgress = candidates.filter(ep => episodeState(ep) === 'inProgress')
  const latest = maxBy(inProgress, ep => ep.lastUpdate)
  if (latest && now - latest.lastUpdate <= RECENT_MS) return latest

  const oldestNew = maxBy(
    candidates.filter(ep => episodeState(ep) === 'new'),
    ep => -ep.publishedAt,
  )
  return oldestNew ?? maxBy(candidates, ep => ep.publishedAt) ?? null
}

// ABS can report a position past the end, or none at all: a share is 0..1.
function progressFraction(position: number, duration: number): number {
  const fraction = duration > 0 ? position / duration : 0
  return Number.isNaN(fraction) ? 0 : Math.min(1, Math.max(0, fraction))
}

export function buildHistory(sessions: ListenSession[], onDevice: ReadonlySet<string>): HistoryEntry[] {
  const groups = new Map<string, ListenSession[]>()
  for (const s of sessions) {
    if (onDevice.has(s.episodeId)) continue
    const key = `${s.libraryItemId}:${s.episodeId}`
    groups.set(key, [...(groups.get(key) ?? []), s])
  }

  const fractionOf = (s: ListenSession) => progressFraction(s.currentTime, s.duration)

  return [...groups.values()]
    .map((group): HistoryEntry => {
      const furthest = maxBy(group, fractionOf)!
      const played = group.some(s => isPlayed(s.currentTime, s.duration))
      return {
        itemId: furthest.libraryItemId,
        episodeId: furthest.episodeId,
        title: furthest.displayTitle,
        show: furthest.displayAuthor,
        outcome: played ? 'played' : 'stopped',
        fraction: fractionOf(furthest),
        listenedAt: Math.max(...group.map(s => s.updatedAt)),
      }
    })
    .sort((a, b) => b.listenedAt - a.listenedAt)
    .slice(0, HISTORY_LIMIT)
}

export function isLive(live: LiveSession | null, episodeId: string, now: number): boolean {
  return live !== null && live.episodeId === episodeId && now - live.lastSync <= LIVE_SESSION_MS
}

export function isSweepCandidate(
  ep: Pick<Episode, 'id' | 'isFinished'>,
  live: LiveSession | null,
  now: number,
): boolean {
  return ep.isFinished && !isLive(live, ep.id, now)
}

// Pending ids: episodes being finished or removed, kept out of the list until the
// server has caught up, so nothing can select an episode that is about to go.
export function hidePending(episodes: Episode[], pending: ReadonlySet<string>): Episode[] {
  return episodes.filter(ep => !pending.has(ep.id))
}

// After a list lands: an id it no longer holds is gone, and the id whose call has
// completed (settled) is released either way, so a failed finish brings its row back.
export function releasePending(
  pending: ReadonlySet<string>, fetched: Episode[], settled?: string,
): ReadonlySet<string> {
  const present = new Set(fetched.map(ep => ep.id))
  return new Set([...pending].filter(id => present.has(id) && id !== settled))
}

export const withoutId = (ids: ReadonlySet<string>, id: string): ReadonlySet<string> =>
  new Set([...ids].filter(other => other !== id))

// The picker's podcast level: every show the clock knows of, from the library list
// first and then from its episodes and history, so a show still lists when the
// library list failed. The selected episode's show leads; the rest go by most
// recent activity, then title. A show with nothing unplayed stays listed.
export function buildPodcastRows(
  podcasts: PodcastSummary[], episodes: Episode[], history: HistoryEntry[], selectedItemId: string | null,
): PodcastRow[] {
  const shows = new Map<string, PodcastSummary>()
  // The first source to name a show keeps it, but an empty title gives way to a later one.
  const learn = (summary: PodcastSummary) => {
    const known = shows.get(summary.itemId)
    if (!known) shows.set(summary.itemId, summary)
    else if (!known.title && summary.title) shows.set(summary.itemId, { ...known, title: summary.title })
  }
  podcasts.forEach(learn)
  episodes.forEach(ep => learn({ itemId: ep.podcast.itemId, title: ep.podcast.title, coverUrl: ep.podcast.coverUrl }))
  history.forEach(h => learn({ itemId: h.itemId, title: h.show, coverUrl: '' }))

  const left = unplayed(episodes)
  return [...shows.values()]
    .map((summary): PodcastRow => {
      const own = left.filter(ep => ep.podcast.itemId === summary.itemId)
      const times = [
        ...own.map(ep => ep.lastUpdate),
        ...history.filter(h => h.itemId === summary.itemId).map(h => h.listenedAt),
      ]
      return {
        ...summary,
        unplayed: own.length,
        lastActivity: Math.max(0, ...times),
        hasSelected: summary.itemId === selectedItemId,
      }
    })
    .sort((a, b) =>
      Number(b.hasSelected) - Number(a.hasSelected)
      || b.lastActivity - a.lastActivity
      || a.title.localeCompare(b.title))
}

function minutesText(seconds: number): string {
  const minutes = Math.round(seconds / 60)
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

/** "31m", or "23m left" once some of it has been heard. */
export function lengthText(duration: number, heard: number): string {
  return heard > 0 && duration > 0
    ? `${minutesText(Math.max(60, duration - heard))} left`
    : minutesText(duration)
}

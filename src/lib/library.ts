import { PLAYED_THRESHOLD, LIVE_SESSION_MS, HISTORY_LIMIT, RECENT_MS } from '../config/library.ts'
import type { Episode, ListenSession, HistoryEntry, LiveSession } from '../types.ts'

export function isPlayed(position: number, duration: number): boolean {
  if (!Number.isFinite(position) || !Number.isFinite(duration)) return false
  if (duration <= 0 || position < 0) return false
  return position / duration >= PLAYED_THRESHOLD
}

export function episodeState(ep: Episode): 'new' | 'inProgress' {
  return ep.startTime > 0 ? 'inProgress' : 'new'
}

export function unplayed(episodes: Episode[]): Episode[] {
  return episodes.filter(ep => !ep.isFinished)
}

const maxBy = <T>(items: T[], key: (item: T) => number): T | undefined =>
  items.reduce<T | undefined>((best, item) => (best === undefined || key(item) > key(best) ? item : best), undefined)

export function pickDefaultEpisode(unplayed: Episode[], now: number): Episode | null {
  const inProgress = unplayed.filter(ep => episodeState(ep) === 'inProgress')
  const latest = maxBy(inProgress, ep => ep.lastUpdate)
  if (latest && now - latest.lastUpdate <= RECENT_MS) return latest

  const oldestNew = maxBy(
    unplayed.filter(ep => episodeState(ep) === 'new'),
    ep => -ep.publishedAt,
  )
  return oldestNew ?? maxBy(unplayed, ep => ep.publishedAt) ?? null
}

export function buildHistory(sessions: ListenSession[], onDevice: ReadonlySet<string>): HistoryEntry[] {
  const groups = new Map<string, ListenSession[]>()
  for (const s of sessions) {
    if (onDevice.has(s.episodeId)) continue
    const key = `${s.libraryItemId}:${s.episodeId}`
    groups.set(key, [...(groups.get(key) ?? []), s])
  }

  const fractionOf = (s: ListenSession) => (s.duration > 0 ? s.currentTime / s.duration : 0)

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

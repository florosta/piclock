import { PLAYED_THRESHOLD, LIVE_SESSION_MS, HISTORY_LIMIT, RECENT_MS } from '../config/library.ts'
import type { Episode, ListenSession, HistoryEntry, LiveSession } from '../types.ts'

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

export function buildHistory(sessions: ListenSession[], onDevice: ReadonlySet<string>): HistoryEntry[] {
  const groups = new Map<string, ListenSession[]>()
  for (const s of sessions) {
    if (onDevice.has(s.episodeId)) continue
    const key = `${s.libraryItemId}:${s.episodeId}`
    groups.set(key, [...(groups.get(key) ?? []), s])
  }

  // ABS can report a position past the end, or none at all: the bar wants 0..1
  const fractionOf = (s: ListenSession) => {
    const fraction = s.duration > 0 ? s.currentTime / s.duration : 0
    return Number.isNaN(fraction) ? 0 : Math.min(1, Math.max(0, fraction))
  }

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

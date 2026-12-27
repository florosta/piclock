import { memo, useMemo, useState } from 'react'
import { STAGE } from '../config/clock'
import type { EpisodesState } from '../hooks/useEpisodes'
import { useOpenRow } from '../hooks/useOpenRow'
import { useStable } from '../hooks/useStable'
import { buildPodcastRows, lengthText, withoutId } from '../lib/library'
import type { Episode, HistoryEntry } from '../types'
import Icon from '../ui/Icon'
import ListStatus from '../ui/ListStatus'
import Scroller from '../ui/Scroller'
import Sheet, { HeadToggle } from '../ui/Sheet'
import { u } from '../ui/stage'
import { s as sheet } from '../ui/styles'
import SwipeRow, { Bin } from '../ui/SwipeRow'
import Touchable from '../ui/Touchable'
import PodcastList from './PodcastList'

const NO_HISTORY: HistoryEntry[] = []

function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

interface Props {
  episodes: EpisodesState
  currentEpisode: Episode | null
  elapsed: number     // seconds, in currentEpisode
  onSelect: (episode: Episode) => void
  onDelete: (episode: Episode) => Promise<void>   // never rejects
  onClose: () => void
}

/**
 * The picker: two levels in one panel, the podcasts and one show's episodes. It
 * opens on the show of the selected episode, or on the podcast list when nothing
 * is selected. The header belongs to the level: "Podcasts", or the show's title, which
 * goes back, and the "All" toggle.
 */
export default function EpisodePicker({ episodes, currentEpisode, elapsed, onSelect, onDelete, onClose }: Props) {
  const { episodes: list, history, podcasts, loading, error } = episodes
  const selectedItemId = currentEpisode?.podcast.itemId ?? null
  // Several times a second while playing, elapsed changes: the lists see only what they show of it.
  const currentLength = currentEpisode && lengthText(currentEpisode.duration, elapsed)
  const select = useStable(onSelect)
  const remove = useStable(onDelete)
  // The open show (its library item id); null is the podcast list.
  const [podcastId, setPodcastId] = useState<string | null>(selectedItemId)
  // Off each time the picker opens; it stays as set while moving between shows.
  const [showAll, setShowAll] = useState(false)

  const rows = useMemo(
    () => buildPodcastRows(podcasts, list, history, selectedItemId),
    [podcasts, list, history, selectedItemId],
  )
  // Memoised, so the episode list sees a new array only when the list itself changes.
  const showEpisodes = useMemo(() => list.filter(ep => ep.podcast.itemId === podcastId), [list, podcastId])
  const showHistory = useMemo(() => history.filter(h => h.itemId === podcastId), [history, podcastId])

  // A show the clock no longer knows of (its last episode just went, and the
  // library list never loaded) falls back to the podcast list.
  const podcast = rows.find(row => row.itemId === podcastId)
  // And forgets it, so a show that comes back on a later refresh cannot pull the
  // view back to its episodes under a finger already on the podcast list.
  if (podcastId !== null && !podcast) setPodcastId(null)

  if (!podcast) {
    return (
      <Sheet title="Podcasts" shown={String(rows.map(row => row.itemId))} onClose={onClose}>
        <PodcastList rows={rows} loading={loading} error={error} onOpen={setPodcastId} />
      </Sheet>
    )
  }

  return (
    <Sheet
      title={podcast.title}
      shown={String(showEpisodes.map(ep => ep.id))}
      onBack={() => setPodcastId(null)}
      onClose={onClose}
      actions={
        <HeadToggle label="Show all" on={showAll} onClick={() => setShowAll(v => !v)}>All</HeadToggle>
      }
    >
      <EpisodeList
        key={podcast.itemId}
        list={showEpisodes}
        history={showAll ? showHistory : NO_HISTORY}
        loading={loading}
        error={error}
        currentId={currentEpisode?.id ?? null}
        currentLength={currentLength}
        onSelect={select}
        onDelete={remove}
      />
    </Sheet>
  )
}

/** One show's episodes: on-device rows that swipe open to a bin, then its history under "All". */
const EpisodeList = memo(function EpisodeList({
  list, history, loading, error, currentId, currentLength, onSelect, onDelete,
}: {
  list: Episode[]
  history: HistoryEntry[]    // already empty unless "All" is on
  loading: boolean
  error: string | null
  currentId: string | null
  currentLength: string | null
  onSelect: (episode: Episode) => void
  onDelete: (episode: Episode) => Promise<void>
}) {
  const { openId, setOpen, onTap } = useOpenRow(list)
  // Ids whose delete is in flight: their Delete is disabled and they cannot reopen.
  const [deleting, setDeleting] = useState<ReadonlySet<string>>(() => new Set())

  function deleteEpisode(ep: Episode) {
    if (deleting.has(ep.id)) return
    setOpen(ep.id, false)
    setDeleting(prev => new Set(prev).add(ep.id))
    const release = () => setDeleting(prev => withoutId(prev, ep.id))
    onDelete(ep).then(release, release)
  }

  return (
    <Scroller style={sheet.list}>
      <div style={sheet.rows}>
        <ListStatus
          loading={loading}
          error={error}
          empty={list.length === 0 && history.length === 0 ? 'No episodes' : null}
        />

        {list.map((ep: Episode) => {
          const current = currentId === ep.id
          const inFlight = deleting.has(ep.id)
          return (
            <SwipeRow
              key={ep.id}
              id={ep.id}
              open={openId === ep.id}
              locked={inFlight}
              onOpenChange={isOpen => setOpen(ep.id, isOpen)}
              revealed={
                <Bin label={`Delete ${ep.title}`} disabled={inFlight} onClick={() => deleteEpisode(ep)} />
              }
            >
              <Touchable
                onClick={() => onTap(ep.id, () => onSelect(ep))}
                active={current}
                style={s.episode}
              >
                <span style={s.what}>
                  <span style={sheet.title}>{ep.title}</span>
                  <span style={s.date}>{formatDate(ep.publishedAt)}</span>
                </span>
                <span style={s.length}>{current ? currentLength : lengthText(ep.duration, ep.startTime)}</span>
              </Touchable>
            </SwipeRow>
          )
        })}

        {/* Listened to and gone: not pressed, so not a block. */}
        {history.map(h => (
          <div key={`${h.itemId}:${h.episodeId}:${h.listenedAt}`} style={s.gone}>
            <span style={s.goneTitle}>{h.title}</span>
            <span>{formatDate(h.listenedAt)}</span>
            {h.outcome === 'played'
              ? <span role="img" aria-label="Played"><Icon name="check" size={u(30)} /></span>
              : <span>{Math.round(h.fraction * 100)}%</span>}
          </div>
        ))}
      </div>
    </Scroller>
  )
})

const s: Record<string, React.CSSProperties> = {
  episode: { ...sheet.row, gap: u(36), padding: `0 ${u(STAGE.inset)}` },
  what: { flex: 1, minWidth: 0 },
  date: { display: 'block', fontSize: u(24), lineHeight: u(26), color: 'var(--quiet)' },
  length: { fontSize: u(28), whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' },
  gone: {
    ...sheet.row, flex: 'none',
    display: 'flex', alignItems: 'center', gap: u(36),
    padding: `0 ${u(STAGE.inset)}`,
    fontSize: u(24), color: 'var(--quiet)',
  },
  goneTitle: { ...sheet.title, flex: 1, minWidth: 0 },
}

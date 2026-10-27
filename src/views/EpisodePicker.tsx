import { useEffect, useState } from 'react'
import type { EpisodesState } from '../hooks/useEpisodes'
import { CONFIRM_TIMEOUT_MS } from '../config/library'
import { episodeState } from '../lib/library'
import type { Episode } from '../types'
import Icon from '../ui/Icon'
import Sheet from '../ui/Sheet'
import { s as sheet } from '../ui/styles'
import Scroller from '../ui/Scroller'
import Touchable from '../ui/Touchable'

function formatDuration(s: number) {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

interface Props {
  episodes: EpisodesState
  currentEpisode: Episode | null
  elapsed: number     // seconds; live for currentEpisode, ep.startTime for others
  onSelect: (episode: Episode) => void
  onDelete: (episode: Episode) => void
  onClose: () => void
}

export default function EpisodePicker({ episodes, currentEpisode, elapsed, onSelect, onDelete, onClose }: Props) {
  const { episodes: list, history, loading, error } = episodes
  const [showAll, setShowAll] = useState(false)
  // The episode whose delete control is armed. Deleting takes two taps on the same
  // row; the state lives here, so closing the picker disarms it too.
  const [confirmId, setConfirmId] = useState<string | null>(null)

  // An armed row disarms itself: walking away must not leave a one-tap delete behind.
  // Keyed on confirmId, so re-arming another row restarts the timer and cleanup
  // cancels it on disarm and on unmount.
  useEffect(() => {
    if (confirmId === null) return
    const timer = setTimeout(() => setConfirmId(null), CONFIRM_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [confirmId])

  const shownHistory = showAll ? history : []
  const empty = list.length === 0 && shownHistory.length === 0 && !loading && !error

  // Any press that does not land on the armed delete control disarms it. Capture
  // phase, so it also runs for presses on other Touchables, which stop nothing but
  // do their own work. A press on another row's delete re-arms that row on click.
  function disarmUnlessOnArmed(e: React.PointerEvent) {
    const armed = (e.target as Element).closest('[data-delete]')?.getAttribute('data-delete')
    if (armed !== confirmId) setConfirmId(null)
  }

  return (
    <Sheet title="Episodes" onClose={onClose}>
      <Scroller style={s.list}>
        {/* Rows are separated by the gap between raised fills, not by rules. */}
        <div style={s.rows} onPointerDownCapture={disarmUnlessOnArmed}>
          <Touchable onClick={() => setShowAll(v => !v)} active={showAll} style={s.toggle}>
            Show all
          </Touchable>

          {loading && <div style={sheet.status}>Loading…</div>}
          {error && <div style={sheet.status}>{error}</div>}
          {empty && (
            <div style={sheet.status}>{showAll ? 'No episodes yet' : 'Nothing on the device'}</div>
          )}

          {list.map((ep: Episode) => {
            const current = currentEpisode?.id === ep.id
            const epElapsed = current ? elapsed : (ep.startTime ?? 0)
            const epProgress = ep.duration > 0 ? epElapsed / ep.duration : 0
            const started = epElapsed > 0
            const isNew = episodeState(ep) === 'new'
            const armed = confirmId === ep.id
            return (
              <div key={ep.id} style={s.rowWrap}>
                <Touchable
                  onClick={() => onSelect(ep)}
                  active={current}
                  style={s.row}
                >
                  <img
                    style={s.cover}
                    src={ep.podcast.coverUrl}
                    alt=""
                    onError={e => { (e.target as HTMLImageElement).style.visibility = 'hidden' }}
                  />
                  <div style={s.info}>
                    <div style={s.epTitle}>{ep.title}</div>
                    <div style={s.epMeta}>
                      {formatDate(ep.publishedAt)} · {started
                        ? `${formatDuration(epElapsed)} / ${formatDuration(ep.duration)}`
                        : formatDuration(ep.duration)}
                    </div>
                    {started && (
                      <div style={s.epProgress}>
                        <div style={{ ...s.epProgressFill, width: `${epProgress * 100}%` }} />
                      </div>
                    )}
                  </div>
                  <span style={s.mark}>
                    {current ? <Icon name="play" /> : isNew && <span style={s.newDot} />}
                  </span>
                </Touchable>

                {/* A sibling of the row, never inside it: the row's select must not fire. */}
                <div data-delete={ep.id}>
                  <Touchable
                    onClick={() => {
                      if (!armed) { setConfirmId(ep.id); return }
                      setConfirmId(null)
                      onDelete(ep)
                    }}
                    style={armed ? s.deleteArmed : s.delete}
                    aria-label={armed ? `Confirm delete ${ep.title}` : `Delete ${ep.title}`}
                  >
                    <Icon name="trash" />
                    {armed && <span style={s.deleteLabel}>Delete</span>}
                  </Touchable>
                </div>
              </div>
            )
          })}

          {/* Played history has no file: a quiet record, not a control. */}
          {shownHistory.map(h => {
            const fraction = h.fraction   // buildHistory keeps it within 0..1
            return (
              <div key={`${h.itemId}:${h.episodeId}:${h.listenedAt}`} style={s.historyRow}>
                <div style={s.info}>
                  <div style={s.epTitle}>{h.title}</div>
                  <div style={s.historyMeta}>{formatDate(h.listenedAt)}</div>
                </div>
                <span style={s.historyMark}>
                  {h.outcome === 'played' ? <Icon name="check" /> : `${Math.round(fraction * 100)}%`}
                </span>
              </div>
            )
          })}
        </div>
      </Scroller>
    </Sheet>
  )
}

// A row's meta line. The history row is already quiet at the row, so its meta
// line takes this as it is; an on-device row's adds its own opacity.
const meta: React.CSSProperties = {
  fontSize: 'var(--t-xs)',
  marginTop: 'var(--s-1)',
  textAlign: 'left',
}

const s: Record<string, React.CSSProperties> = {
  list: {
    flex: 1, minHeight: 0,
    padding: '0 var(--s-4) var(--s-4)',
  },
  rows: { display: 'flex', flexDirection: 'column', gap: 'var(--s-1)' },
  toggle: {
    alignSelf: 'flex-start', flexShrink: 0,
    height: '9vw', padding: '0 var(--s-3)',
    fontSize: 'var(--t-sm)',
  },
  rowWrap: { display: 'flex', alignItems: 'stretch', gap: 'var(--s-1)', flexShrink: 0 },
  row: {
    flex: 1, minWidth: 0,
    display: 'flex', alignItems: 'center', gap: 'var(--s-3)',
    padding: 'var(--s-2) var(--s-3)',
    borderRadius: 'var(--r-md)',
    textAlign: 'left',
    opacity: 1,
  },
  cover: {
    width: '10vw', height: '10vw', borderRadius: 'var(--r-sm)',
    objectFit: 'cover', flexShrink: 0,
    background: 'var(--surface)',
  },
  info: { flex: 1, overflow: 'hidden', minWidth: 0 },
  epTitle: {
    fontSize: 'var(--t-md)',
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
    textAlign: 'left',
  },
  epMeta: { ...meta, opacity: 'var(--o-tertiary)' },
  mark: {
    width: 'var(--t-lg)', fontSize: 'var(--t-lg)', flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  newDot: {
    width: 'var(--s-2)', height: 'var(--s-2)', borderRadius: '50%',
    background: 'var(--amber)',
  },
  delete: { width: '12vw', height: '100%', fontSize: 'var(--t-lg)' },
  deleteArmed: {
    width: '22vw', height: '100%', gap: 'var(--s-1)',
    fontSize: 'var(--t-lg)',
    background: 'var(--amber)', color: 'var(--bg)', opacity: 'var(--o-full)',
  },
  deleteLabel: { fontSize: 'var(--t-md)' },
  historyRow: {
    display: 'flex', alignItems: 'center', gap: 'var(--s-3)', flexShrink: 0,
    padding: 'var(--s-2) var(--s-3)',
    borderRadius: 'var(--r-md)',
    background: 'var(--surface-raised)',
    opacity: 'var(--o-tertiary)',
  },
  historyMeta: meta,
  historyMark: {
    fontSize: 'var(--t-md)', flexShrink: 0,
    display: 'flex', alignItems: 'center',
  },
  epProgress: {
    marginTop: 'var(--s-1)',
    height: '0.3vw',
    background: 'var(--surface)',
    borderRadius: '999px',
    overflow: 'hidden',
  },
  epProgressFill: {
    height: '100%',
    background: 'var(--amber-dim)',
  },
}

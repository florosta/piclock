import { useEffect, useMemo, useRef, useState } from 'react'
import type { EpisodesState } from '../hooks/useEpisodes'
import { CONFIRM_TIMEOUT_MS } from '../config/library'
import { buildPodcastRows, episodeState, withoutId } from '../lib/library'
import { snapsOpen, swipeAxis, swipeOffset, type SwipeAxis } from '../lib/swipe'
import type { Episode, HistoryEntry } from '../types'
import Icon from '../ui/Icon'
import Sheet from '../ui/Sheet'
import { meta, s as sheet } from '../ui/styles'
import Scroller from '../ui/Scroller'
import Touchable, { DRAG_SLOP } from '../ui/Touchable'
import PodcastList from './PodcastList'

// How far a row slides left to show its Delete button.
const REVEAL_WIDTH = '22vw'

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
  onDelete: (episode: Episode) => Promise<void>   // never rejects
  onClose: () => void
}

/**
 * The picker: two levels in one sheet, the podcasts and one show's episodes. It
 * opens on the show of the selected episode, or on the podcast list when nothing
 * is selected. The title bar belongs to the level: "Podcasts", or the back arrow,
 * the show's title and the "All" toggle.
 */
export default function EpisodePicker({ episodes, currentEpisode, elapsed, onSelect, onDelete, onClose }: Props) {
  const { episodes: list, history, podcasts, loading, error } = episodes
  const selectedItemId = currentEpisode?.podcast.itemId ?? null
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

  if (!podcast) {
    return (
      <Sheet title="Podcasts" onClose={onClose}>
        <PodcastList rows={rows} loading={loading} error={error} onOpen={setPodcastId} />
      </Sheet>
    )
  }

  return (
    <Sheet
      title={podcast.title}
      onBack={() => setPodcastId(null)}
      onClose={onClose}
      actions={
        // The icon says on or off; the word says what is on.
        <Touchable
          onClick={() => setShowAll(v => !v)}
          style={{ ...s.toggle, opacity: showAll ? 'var(--o-full)' : 'var(--o-secondary)' }}
          aria-label="Show all"
        >
          <Icon name={showAll ? 'toggleOn' : 'toggleOff'} />
          <span style={s.toggleLabel}>All</span>
        </Touchable>
      }
    >
      <EpisodeList
        key={podcast.itemId}
        list={showEpisodes}
        history={showAll ? showHistory : []}
        showAll={showAll}
        loading={loading}
        error={error}
        currentEpisode={currentEpisode}
        elapsed={elapsed}
        onSelect={onSelect}
        onDelete={onDelete}
      />
    </Sheet>
  )
}

/** One show's episodes: on-device rows that swipe open to Delete, then its history under "All". */
function EpisodeList({ list, history, showAll, loading, error, currentEpisode, elapsed, onSelect, onDelete }: {
  list: Episode[]
  history: HistoryEntry[]    // already empty unless "All" is on
  showAll: boolean
  loading: boolean
  error: string | null
  currentEpisode: Episode | null
  elapsed: number
  onSelect: (episode: Episode) => void
  onDelete: (episode: Episode) => Promise<void>
}) {
  // The row swiped open to show its Delete button: at most one at a time. The state
  // lives here, so closing the picker, or going back to the podcasts, closes it too.
  const [openId, setOpenId] = useState<string | null>(null)
  // Ids whose delete is in flight: their Delete is disabled and they cannot reopen.
  const [deleting, setDeleting] = useState<ReadonlySet<string>>(() => new Set())

  // A new list (a refresh, a row gone) closes any open row, rather than leave the
  // same id open over a list that has moved under it.
  const [listShown, setListShown] = useState(list)
  if (list !== listShown) {
    setListShown(list)
    setOpenId(null)
  }

  // Set when a press closed the open row, so the click ending that press does not
  // also select the row it landed on: selecting plays, starts the sleep timer and
  // closes the picker. Cleared as every press begins, by a listener added at mount
  // and so always ahead of the one below that sets it. (A setTimeout(0) from the
  // press would clear it while the finger is still down, before the click.)
  const swallowClick = useRef(false)
  useEffect(() => {
    function clear() { swallowClick.current = false }
    window.addEventListener('pointerdown', clear, true)
    return () => window.removeEventListener('pointerdown', clear, true)
  }, [])

  // An open row closes itself after a while, and on any press that does not land on
  // it: walking away must not leave a one-tap delete behind. Capture phase on the
  // window, so it runs before any control's own handler and wherever the press lands.
  // Keyed on openId, so opening another row restarts the timer.
  useEffect(() => {
    if (openId === null) return
    const timer = setTimeout(() => setOpenId(null), CONFIRM_TIMEOUT_MS)
    function closeUnlessOnOpen(e: PointerEvent) {
      const on = (e.target as Element).closest?.('[data-swipe]')?.getAttribute('data-swipe')
      if (on !== openId) {
        swallowClick.current = true
        setOpenId(null)
      }
    }
    window.addEventListener('pointerdown', closeUnlessOnOpen, true)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerdown', closeUnlessOnOpen, true)
    }
  }, [openId])

  function deleteEpisode(ep: Episode) {
    if (deleting.has(ep.id)) return
    setOpenId(null)
    setDeleting(prev => new Set(prev).add(ep.id))
    const release = () => setDeleting(prev => withoutId(prev, ep.id))
    onDelete(ep).then(release, release)
  }

  const empty = list.length === 0 && history.length === 0 && !loading && !error

  return (
    <Scroller style={sheet.list}>
      {/* Rows are separated by the gap between raised fills, not by rules. */}
      <div style={sheet.rows}>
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
          const open = openId === ep.id
          const inFlight = deleting.has(ep.id)
          return (
            <SwipeRow
              key={ep.id}
              id={ep.id}
              open={open}
              locked={inFlight}
              onOpenChange={isOpen => setOpenId(cur => isOpen ? ep.id : (cur === ep.id ? null : cur))}
              revealed={
                <Touchable
                  onClick={() => deleteEpisode(ep)}
                  disabled={inFlight}
                  style={s.delete}
                  aria-label={`Delete ${ep.title}`}
                >
                  <Icon name="trash" />
                  <span style={s.deleteLabel}>Delete</span>
                </Touchable>
              }
            >
              {/* A tap on an open row closes it, and so does the first tap anywhere
                  while a row is open: neither selects. */}
              <Touchable
                onClick={() => open || swallowClick.current ? setOpenId(null) : onSelect(ep)}
                active={current}
                style={sheet.row}
              >
                <img
                  style={sheet.cover}
                  src={ep.podcast.coverUrl}
                  alt=""
                  draggable={false}
                  onError={e => { (e.target as HTMLImageElement).style.visibility = 'hidden' }}
                />
                <div style={sheet.info}>
                  <div style={sheet.epTitle}>{ep.title}</div>
                  <div style={sheet.epMeta}>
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
                <span style={sheet.mark}>
                  {current ? <Icon name="play" /> : isNew && <span style={s.newDot} />}
                </span>
              </Touchable>
            </SwipeRow>
          )
        })}

        {/* Played history has no file: a quiet record, not a control. */}
        {history.map(h => {
          const fraction = h.fraction   // buildHistory keeps it within 0..1
          return (
            <div key={`${h.itemId}:${h.episodeId}:${h.listenedAt}`} style={s.historyRow}>
              <div style={sheet.info}>
                <div style={sheet.epTitle}>{h.title}</div>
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
  )
}

/**
 * A row that slides left to show what sits behind it (here, Delete).
 *
 * Tracked with pointer listeners on the window, like ui/Touchable, so it works
 * whether the panel reports touch or mouse pointers. A press stays a tap until it
 * travels past DRAG_SLOP; it is a swipe only if it went more sideways than vertical,
 * and a vertical drag is left alone for the list to scroll (touch-action: pan-y for
 * touch, Scroller's own drag for a mouse). Past the slop the row's Touchable has
 * already cancelled its tap, so a swipe never selects.
 */
function SwipeRow({ id, open, locked, onOpenChange, revealed, children }: {
  id: string
  open: boolean
  /** A delete is in flight: the row cannot be swiped open. */
  locked: boolean
  onOpenChange: (open: boolean) => void
  revealed: React.ReactNode
  children: React.ReactNode
}) {
  const reveal = useRef<HTMLDivElement>(null)
  const gesture = useRef<{
    pointerId: number; x: number; y: number
    start: number; offset: number; width: number; axis: SwipeAxis
  } | null>(null)
  const [tracking, setTracking] = useState(false)
  // px from closed while the row follows the finger; null when it rests open or closed
  const [dragOffset, setDragOffset] = useState<number | null>(null)
  // The closed row has slid all the way back over what it reveals. Until then the
  // Delete tile stays drawn, or a blank strip shows while the row slides home.
  const [covered, setCovered] = useState(true)
  const changeOpen = useRef(onOpenChange)
  useEffect(() => { changeOpen.current = onOpenChange })

  function onPointerDown(e: React.PointerEvent) {
    const width = reveal.current?.offsetWidth ?? 0
    if (locked || !width) return
    const start = open ? -width : 0
    gesture.current = {
      pointerId: e.pointerId, x: e.clientX, y: e.clientY,
      start, offset: start, width, axis: 'undecided',
    }
    setTracking(true)
  }

  useEffect(() => {
    if (!tracking) return

    function move(e: PointerEvent) {
      const g = gesture.current
      if (!g || e.pointerId !== g.pointerId) return
      const dx = e.clientX - g.x
      if (g.axis === 'undecided') g.axis = swipeAxis(dx, e.clientY - g.y, DRAG_SLOP)
      if (g.axis !== 'horizontal') return
      g.offset = swipeOffset(g.start, dx, g.width)
      setCovered(false)
      setDragOffset(g.offset)
    }
    function up(e: PointerEvent) {
      const g = gesture.current
      if (!g || e.pointerId !== g.pointerId) return
      gesture.current = null
      setTracking(false)
      setDragOffset(null)
      if (g.axis === 'horizontal') changeOpen.current(snapsOpen(g.offset, g.width))
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [tracking])

  const transform = dragOffset !== null ? `translateX(${dragOffset}px)`
    : open ? `translateX(calc(-1 * ${REVEAL_WIDTH}))`
    : 'none'

  return (
    <div data-swipe={id} style={s.swipe} onPointerDown={onPointerDown}>
      <div
        ref={reveal}
        style={{ ...s.reveal, visibility: open || dragOffset !== null || !covered ? 'visible' : 'hidden' }}
      >
        {revealed}
      </div>
      <div
        style={{
          ...s.slide,
          transform,
          transition: dragOffset !== null ? 'none' : 'transform var(--dur) ease-out',
        }}
        // Its own slide only: the row's press scale bubbles a transitionend too.
        onTransitionEnd={e => { if (e.target === e.currentTarget && !open) setCovered(true) }}
      >
        {children}
      </div>
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  // Sized and bare like the header's IconButtons, widened for its label.
  toggle: {
    ...sheet.iconBtn,
    width: 'auto', padding: '0 var(--s-2)', gap: 'var(--s-1)',
  },
  toggleLabel: { fontSize: 'var(--t-sm)', letterSpacing: 'var(--track-label)' },
  // The row and what its slide reveals share one clipped, rounded box. Vertical
  // drags stay with the list; only a sideways one is the row's.
  swipe: {
    position: 'relative', flexShrink: 0,
    overflow: 'hidden', borderRadius: 'var(--r-md)',
    touchAction: 'pan-y',
  },
  // Behind the row, at its right edge. The left padding is the gap that keeps
  // Delete a tile of its own beside the slid row.
  reveal: {
    position: 'absolute', top: 0, right: 0, bottom: 0,
    width: REVEAL_WIDTH, paddingLeft: 'var(--s-1)',
    display: 'flex',
  },
  // Opaque, the sheet's own fill: the row's lit and pressed fills are translucent,
  // and what is behind must not show through them.
  slide: {
    position: 'relative',
    display: 'flex',
    background: 'var(--surface)',
  },
  newDot: {
    width: 'var(--s-2)', height: 'var(--s-2)', borderRadius: '50%',
    background: 'var(--amber)',
  },
  delete: {
    flex: 1, height: '100%', gap: 'var(--s-1)',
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

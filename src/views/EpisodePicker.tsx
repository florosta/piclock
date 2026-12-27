import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { STAGE } from '../config/clock'
import type { EpisodesState } from '../hooks/useEpisodes'
import { useStable } from '../hooks/useStable'
import { CONFIRM_TIMEOUT_MS } from '../config/library'
import { CORNER } from '../lib/slab'
import { buildPodcastRows, lengthText, withoutId } from '../lib/library'
import { snapsOpen, swipeAxis, swipeOffset, type SwipeAxis } from '../lib/swipe'
import type { Episode, HistoryEntry } from '../types'
import Icon from '../ui/Icon'
import ListStatus from '../ui/ListStatus'
import Scroller from '../ui/Scroller'
import Sheet, { HeadToggle } from '../ui/Sheet'
import { u } from '../ui/stage'
import { lines, s as sheet } from '../ui/styles'
import Touchable, { DRAG_SLOP } from '../ui/Touchable'
import PodcastList from './PodcastList'

const BIN = 192
// How much shorter an open row is: by the bin, and a gap beside it.
const REVEAL_WIDTH = u(BIN + STAGE.gap)
const SNAP_MS = 160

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

  // Set when a press in the panel closed the open row, so that the click ending that press does
  // nothing else, whatever it landed on. The side bar's keys still work. Cleared as every press
  // begins, by a listener added at mount and so always ahead of the one below that sets it. (A
  // setTimeout(0) from the press would clear it while the finger is still down, before the click.)
  const swallowClick = useRef(false)
  // The press began on the open row: its click closes that row, even if it has closed itself since.
  const pressedOpen = useRef(false)
  useEffect(() => {
    function clear() { swallowClick.current = pressedOpen.current = false }
    function swallow(e: MouseEvent) {
      if (e.detail === 0) clear()  // a key's click: no press behind it
      else if (swallowClick.current) e.stopPropagation()
    }
    window.addEventListener('pointerdown', clear, true)
    window.addEventListener('click', swallow, true)
    return () => {
      window.removeEventListener('pointerdown', clear, true)
      window.removeEventListener('click', swallow, true)
    }
  }, [])

  // An open row closes itself after a while, and on any press that does not land on
  // it: walking away must not leave a one-tap delete behind. Capture phase on the
  // window, so it runs before any control's own handler and wherever the press lands.
  // Keyed on openId, so opening another row restarts the timer.
  useEffect(() => {
    if (openId === null) return
    const timer = setTimeout(() => setOpenId(null), CONFIRM_TIMEOUT_MS)
    function closeUnlessOnOpen(e: PointerEvent) {
      const target = e.target as Element
      const on = target.closest?.('[data-swipe]')?.getAttribute('data-swipe')
      if (on === openId) pressedOpen.current = true
      else {
        swallowClick.current = Boolean(target.closest?.('[data-panel]'))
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
                  active
                  style={s.bin}
                  aria-label={`Delete ${ep.title}`}
                >
                  <Icon name="trash" />
                </Touchable>
              }
            >
              {/* A tap on an open row closes it. */}
              <Touchable
                onClick={() => open || pressedOpen.current ? setOpenId(null) : onSelect(ep)}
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
              ? <span role="img" aria-label="Played"><Icon name="check" style={{ fontSize: u(30) }} /></span>
              : <span>{Math.round(h.fraction * 100)}%</span>}
          </div>
        ))}
      </div>
    </Scroller>
  )
})

/**
 * A row that a swipe left makes shorter, to let something in from the right (here, a bin). What
 * is on the row stays where it is: its frame slides left, and its contents as far right within it.
 * So it is all transforms, and nothing wraps again.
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

  const offset = dragOffset !== null ? `${dragOffset}px` : open ? `calc(-1 * ${REVEAL_WIDTH})` : '0px'
  const shown = open || dragOffset !== null
  const snap = `transform ${SNAP_MS}ms ease-out`
  const slide = (transform: string, transition = snap): React.CSSProperties => ({
    transform, transition: dragOffset !== null ? 'none' : transition,
  })

  return (
    <div data-swipe={id} style={s.swipe} onPointerDown={onPointerDown}>
      <div
        ref={reveal}
        className="slides"
        style={{
          ...s.reveal,
          ...slide(`translateX(calc(100% + ${offset}))`, `${snap}, visibility 0s ${shown ? 0 : SNAP_MS}ms`),
          // Hidden once it is out, so that neither a keyboard nor a screen reader finds it.
          visibility: shown ? 'visible' : 'hidden',
        }}
      >
        {revealed}
      </div>
      <div className="slides" style={{ ...s.frame, ...slide(`translateX(${offset})`) }}>
        <div className="slides" style={{ ...s.content, ...slide(`translateX(calc(-1 * ${offset}))`) }}>
          {children}
        </div>
      </div>
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  // Clips the bin on its way in, and the frame's left end on its way out: round, so that the row
  // keeps its corners there. Vertical drags stay with the list; only a sideways one is the row's.
  swipe: {
    position: 'relative', flexShrink: 0,
    overflow: 'hidden', borderRadius: u(CORNER),
    touchAction: 'pan-y',
  },
  // The left padding is the gap that keeps the bin a piece of its own beside the row.
  reveal: {
    position: 'absolute', top: 0, right: 0, bottom: 0,
    width: REVEAL_WIDTH, paddingLeft: u(STAGE.gap),
    display: 'flex',
  },
  // Its right end is the row's.
  frame: { position: 'relative', overflow: 'hidden', borderRadius: u(CORNER) },
  content: { display: 'flex' },
  bin: { flex: 1, fontSize: u(42) },

  episode: { ...sheet.row, gap: u(36), padding: `${u(18)} ${u(36)}` },
  what: { flex: 1, minWidth: 0 },
  date: { display: 'block', fontSize: u(24), lineHeight: u(30), color: 'var(--quiet)' },
  length: { fontSize: u(28), whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' },
  gone: {
    flexShrink: 0, minHeight: u(84),
    display: 'flex', alignItems: 'center', gap: u(36),
    padding: `${u(12)} ${u(36)}`,
    fontSize: u(24), color: 'var(--quiet)',
  },
  goneTitle: { flex: 1, minWidth: 0, fontSize: u(30), lineHeight: u(36), ...lines(2) },
}

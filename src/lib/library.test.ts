import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  isPlayed, episodeState, unplayed, pickDefaultEpisode,
  buildHistory, isLive, savedProgress, isSweepCandidate, hidePending, releasePending, withoutId,
  buildPodcastRows,
} from './library.ts'
import type { Episode, HistoryEntry, ListenSession, PodcastSummary } from '../types.ts'
import { PLAYED_THRESHOLD } from '../config/library.ts'

const DAY = 24 * 60 * 60 * 1000
const NOW = 1_000_000_000_000

const ep = (id: string, over: Partial<Episode> = {}): Episode => ({
  id,
  title: id,
  duration: 100,
  publishedAt: 0,
  startTime: 0,
  isFinished: false,
  lastUpdate: 0,
  audioTrack: { ino: 'ino' },
  podcast: { title: 'Show', itemId: 'item', coverUrl: '' },
  ...over,
})

const session = (episodeId: string, over: Partial<ListenSession> = {}): ListenSession => ({
  libraryItemId: 'item',
  episodeId,
  displayTitle: episodeId,
  displayAuthor: 'Show',
  currentTime: 10,
  duration: 100,
  timeListening: 10,
  updatedAt: 1,
  ...over,
})

test('isPlayed', () => {
  assert.equal(isPlayed(1886.9, 1886.9), true)
  assert.equal(isPlayed(1890, 1886.9), true)
  assert.equal(isPlayed(97.5, 100), true)
  assert.equal(isPlayed(97.49, 100), false)
  assert.equal(isPlayed(5, 0), false)
  assert.equal(isPlayed(5, NaN), false)
  assert.equal(isPlayed(NaN, 100), false)
  assert.equal(isPlayed(-1, 100), false)
})

test('episodeState', () => {
  assert.equal(episodeState(ep('a', { startTime: 0 })), 'new')
  assert.equal(episodeState(ep('a', { startTime: 30 })), 'inProgress')
})

test('unplayed drops finished and keeps order', () => {
  const list = [ep('a'), ep('b', { isFinished: true }), ep('c')]
  assert.deepEqual(unplayed(list).map(e => e.id), ['a', 'c'])
})

test('pickDefaultEpisode', () => {
  const recent = ep('recent', { startTime: 5, lastUpdate: NOW - DAY, publishedAt: 50 })
  const oldNew = ep('oldNew', { publishedAt: 10 })
  assert.equal(pickDefaultEpisode([oldNew, recent], NOW)?.id, 'recent')

  const stale = ep('stale', { startTime: 5, lastUpdate: NOW - 8 * DAY, publishedAt: 50 })
  assert.equal(pickDefaultEpisode([stale, ep('n1', { publishedAt: 20 }), oldNew], NOW)?.id, 'oldNew')

  assert.equal(
    pickDefaultEpisode([ep('x', { publishedAt: 30 }), ep('y', { publishedAt: 20 })], NOW)?.id,
    'y',
  )

  const old1 = ep('old1', { startTime: 5, lastUpdate: NOW - 9 * DAY, publishedAt: 10 })
  const old2 = ep('old2', { startTime: 5, lastUpdate: NOW - 10 * DAY, publishedAt: 90 })
  assert.equal(pickDefaultEpisode([old1, old2], NOW)?.id, 'old2')

  assert.equal(pickDefaultEpisode([], NOW), null)
})

test('buildHistory', () => {
  const none = new Set<string>()
  assert.deepEqual(buildHistory([], none), [])

  const merged = buildHistory([
    session('a', { currentTime: 20, updatedAt: 5 }),
    session('a', { currentTime: 40, updatedAt: 9 }),
  ], none)
  assert.equal(merged.length, 1)
  assert.equal(merged[0].outcome, 'stopped')
  assert.equal(merged[0].fraction, 0.4)
  assert.equal(merged[0].listenedAt, 9)

  const played = buildHistory([
    session('a', { currentTime: 98 }),
    session('a', { currentTime: 10 }),
  ], none)
  assert.equal(played[0].outcome, 'played')

  const device = buildHistory([session('a'), session('b')], new Set(['a']))
  assert.deepEqual(device.map(h => h.episodeId), ['b'])

  // shuffled input: the order must come from listenedAt, not from where a session sat
  const many = Array.from({ length: 60 }, (_, i) => session(`e${(i * 7) % 60}`, { updatedAt: (i * 7) % 60 }))
  const out = buildHistory(many, none)
  assert.equal(out.length, 50)
  assert.deepEqual(
    out.map(h => h.episodeId),
    Array.from({ length: 50 }, (_, i) => `e${59 - i}`),
  )
})

test('buildHistory: fraction stays within 0..1', () => {
  const none = new Set<string>()
  const [over] = buildHistory([session('a', { currentTime: 150, duration: 100 })], none)
  assert.equal(over.fraction, 1)
  const [under] = buildHistory([session('a', { currentTime: -5, duration: 100 })], none)
  assert.equal(under.fraction, 0)
})

test('buildHistory: a NaN position counts as 0', () => {
  const [entry] = buildHistory([session('a', { currentTime: NaN, duration: 100 })], new Set())
  assert.equal(entry.fraction, 0)
  assert.equal(entry.outcome, 'stopped')
})

test('buildHistory: a NaN position does not hide a further session of the same episode', () => {
  const [entry] = buildHistory([
    session('a', { currentTime: NaN, updatedAt: 2 }),
    session('a', { currentTime: 40, updatedAt: 1 }),
  ], new Set())
  assert.equal(entry.fraction, 0.4)
})

test('buildHistory: the same episode id under two library items stays two entries', () => {
  const out = buildHistory([
    session('e', { libraryItemId: 'show-a', currentTime: 98, updatedAt: 2 }),
    session('e', { libraryItemId: 'show-b', currentTime: 10, updatedAt: 1 }),
  ], new Set())
  assert.deepEqual(
    out.map(h => [h.itemId, h.episodeId, h.outcome]),
    [['show-a', 'e', 'played'], ['show-b', 'e', 'stopped']],
  )
})

test('isLive and isSweepCandidate', () => {
  const live = { episodeId: 'a', lastSync: NOW - 90_000 }
  assert.equal(isLive(live, 'a', NOW), true)
  assert.equal(isLive(live, 'a', NOW + 1), false)
  assert.equal(isLive(live, 'b', NOW), false)
  assert.equal(isLive(null, 'a', NOW), false)

  assert.equal(isSweepCandidate({ id: 'a', isFinished: true }, live, NOW), false)
  assert.equal(isSweepCandidate({ id: 'a', isFinished: true }, live, NOW + 1), true)
  assert.equal(isSweepCandidate({ id: 'b', isFinished: true }, live, NOW), true)
  assert.equal(isSweepCandidate({ id: 'a', isFinished: false }, null, NOW), false)
  assert.equal(isSweepCandidate({ id: 'a', isFinished: true }, null, NOW), true)
})

test('hidePending: leaves out episodes being finished or removed', () => {
  const list = [ep('a'), ep('b'), ep('c')]
  assert.deepEqual(hidePending(list, new Set(['b'])).map(e => e.id), ['a', 'c'])
  assert.deepEqual(hidePending(list, new Set()).map(e => e.id), ['a', 'b', 'c'])
})

test('releasePending: a fetched list that still holds an id keeps it hidden', () => {
  // the picker opened while the finish was in flight
  assert.deepEqual([...releasePending(new Set(['a']), [ep('a'), ep('b')])], ['a'])
})

test('releasePending: an id missing from the fetched list is released', () => {
  assert.deepEqual([...releasePending(new Set(['a', 'b']), [ep('b')])], ['b'])
})

test('releasePending: the settled id is released even when the list still holds it', () => {
  // the finish failed: the episode is still on the server and comes back
  assert.deepEqual([...releasePending(new Set(['a', 'b']), [ep('a'), ep('b')], 'a')], ['b'])
})

test('withoutId: drops one id and leaves the input alone', () => {
  const ids = new Set(['a', 'b'])
  assert.deepEqual([...withoutId(ids, 'a')], ['b'])
  assert.deepEqual([...ids], ['a', 'b'])
})

test('savedProgress: the fraction below the played threshold', () => {
  assert.equal(savedProgress(30, 100), 0.3)
  assert.equal(savedProgress(97, 100), 0.97)
})

test('savedProgress: at or past the threshold it stays below it, so a save cannot read as finished', () => {
  for (const position of [97.5, 99, 100, 120]) {
    const progress = savedProgress(position, 100)
    assert.ok(progress < PLAYED_THRESHOLD, `${position}: ${progress}`)
    assert.equal(isPlayed(progress * 100, 100), false)
  }
})

// ── buildPodcastRows ─────────────────────────────────────────────────────
const show = (itemId: string, title = itemId): PodcastSummary => ({ itemId, title, coverUrl: `cover-${itemId}` })
const onShow = (id: string, itemId: string, over: Partial<Episode> = {}) =>
  ep(id, { podcast: { title: itemId, itemId, coverUrl: `cover-${itemId}` }, ...over })
const heard = (itemId: string, listenedAt: number, over: Partial<HistoryEntry> = {}): HistoryEntry => ({
  itemId, episodeId: `h-${itemId}-${listenedAt}`, title: 'Heard', show: `Show ${itemId}`,
  outcome: 'played', fraction: 1, listenedAt, ...over,
})

test('buildPodcastRows: empty input lists nothing', () => {
  assert.deepEqual(buildPodcastRows([], [], [], null), [])
})

test('buildPodcastRows: counts, in progress and activity per show', () => {
  const rows = buildPodcastRows(
    [show('a', 'Alpha')],
    [onShow('1', 'a', { lastUpdate: 5 }), onShow('2', 'a', { startTime: 30, lastUpdate: 9 })],
    [heard('a', 7)],
    null,
  )
  assert.deepEqual(rows, [{
    itemId: 'a', title: 'Alpha', coverUrl: 'cover-a',
    unplayed: 2, inProgress: true, progress: 0.3, lastActivity: 9, hasSelected: false,
  }])
})

test('buildPodcastRows: finished episodes are not counted as unplayed', () => {
  const [row] = buildPodcastRows([show('a')], [onShow('1', 'a'), onShow('2', 'a', { isFinished: true })], [], null)
  assert.equal(row.unplayed, 1)
})

test('buildPodcastRows: most recent activity first, then title', () => {
  const rows = buildPodcastRows(
    [show('q', 'Quiet'), show('b', 'Beta'), show('a', 'Alpha'), show('h', 'Heard')],
    [onShow('1', 'b', { lastUpdate: 20 }), onShow('2', 'a')],
    [heard('h', 50)],
    null,
  )
  assert.deepEqual(rows.map(r => r.itemId), ['h', 'b', 'a', 'q'])
})

test('buildPodcastRows: a show with nothing unplayed stays listed', () => {
  const rows = buildPodcastRows([show('a'), show('b')], [onShow('1', 'a')], [], null)
  assert.deepEqual(rows.map(r => [r.itemId, r.unplayed, r.inProgress]), [['a', 1, false], ['b', 0, false]])
})

test('buildPodcastRows: the selected episode\'s show comes first, whatever its activity', () => {
  const rows = buildPodcastRows(
    [show('a', 'Alpha'), show('z', 'Zed')],
    [onShow('1', 'a', { lastUpdate: 99 })],
    [],
    'z',
  )
  assert.deepEqual(rows.map(r => [r.itemId, r.hasSelected]), [['z', true], ['a', false]])
})

test('buildPodcastRows: a show known only from episodes is listed from them', () => {
  const rows = buildPodcastRows([], [onShow('1', 'a', { lastUpdate: 3 })], [], null)
  assert.deepEqual(rows, [{
    itemId: 'a', title: 'a', coverUrl: 'cover-a',
    unplayed: 1, inProgress: false, progress: 0, lastActivity: 3, hasSelected: false,
  }])
})

test('buildPodcastRows: a show known only from history is listed from it, without a cover', () => {
  const rows = buildPodcastRows([], [], [heard('a', 4), heard('a', 8)], 'a')
  assert.deepEqual(rows, [{
    itemId: 'a', title: 'Show a', coverUrl: '',
    unplayed: 0, inProgress: false, progress: 0, lastActivity: 8, hasSelected: true,
  }])
})

test('buildPodcastRows: the summary wins over episode data for title and cover', () => {
  const [row] = buildPodcastRows([show('a', 'From the library')], [onShow('1', 'a')], [heard('a', 1)], null)
  assert.equal(row.title, 'From the library')
  assert.equal(row.coverUrl, 'cover-a')
})

test('buildPodcastRows: progress is the most recently touched in-progress episode\'s', () => {
  const [row] = buildPodcastRows([show('a')], [
    onShow('1', 'a', { startTime: 80, lastUpdate: 5 }),
    onShow('2', 'a', { startTime: 25, lastUpdate: 9 }),
    onShow('3', 'a', { lastUpdate: 20 }),        // new: touched later, but not in progress
  ], [], null)
  assert.equal(row.progress, 0.25)
})

test('buildPodcastRows: progress is 0 with nothing in progress, or a duration of 0', () => {
  const rows = buildPodcastRows([show('a'), show('b')], [
    onShow('1', 'a'),
    onShow('2', 'b', { startTime: 30, duration: 0 }),
  ], [], null)
  assert.deepEqual(rows.map(r => [r.itemId, r.progress]), [['a', 0], ['b', 0]])
})

test('buildPodcastRows: progress stays within 0..1', () => {
  const [row] = buildPodcastRows([], [onShow('1', 'a', { startTime: 150, duration: 100 })], [], null)
  assert.equal(row.progress, 1)
})

test('buildPodcastRows: an empty summary title gives way to the episode\'s', () => {
  const [row] = buildPodcastRows(
    [{ itemId: 'a', title: '', coverUrl: 'c' }], [onShow('1', 'a')], [heard('a', 1)], null,
  )
  assert.equal(row.title, 'a')
  assert.equal(row.coverUrl, 'c')
})

test('buildPodcastRows: an empty title gives way to history\'s when no episode names it', () => {
  const [row] = buildPodcastRows([{ itemId: 'a', title: '', coverUrl: '' }], [], [heard('a', 1)], null)
  assert.equal(row.title, 'Show a')
})

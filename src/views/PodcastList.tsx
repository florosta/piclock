import { memo } from 'react'
import type { PodcastRow } from '../types'
import Cover from '../ui/Cover'
import ListStatus from '../ui/ListStatus'
import Scroller from '../ui/Scroller'
import { u } from '../ui/stage'
import { lines, s as sheet } from '../ui/styles'
import Touchable from '../ui/Touchable'

interface Props {
  rows: PodcastRow[]       // buildPodcastRows: in the order they are listed
  loading: boolean
  error: string | null
  onOpen: (itemId: string) => void
}

/**
 * The picker's podcast level: one row per show, with how many are unplayed. The show holding the
 * selected episode is lit. A show with nothing on the device stays listed, quieter, so it can
 * still be opened for its history.
 */
export default memo(function PodcastList({ rows, loading, error, onOpen }: Props) {
  return (
    <Scroller style={sheet.list}>
      <div style={sheet.rows}>
        <ListStatus loading={loading} error={error} empty={rows.length === 0 ? 'No podcasts' : null} />

        {rows.map(({ itemId, title, coverUrl, unplayed, hasSelected }) => (
          <Touchable
            key={itemId}
            onClick={() => onOpen(itemId)}
            active={hasSelected}
            aria-label={`${title}, ${unplayed} unplayed`}
            style={s.row}
          >
            <Cover src={coverUrl} />
            <span style={s.text}>
              <span style={{ ...s.name, ...(unplayed === 0 ? s.none : {}) }}>{title}</span>
            </span>
            {unplayed > 0 && <span style={s.count}>{unplayed}</span>}
          </Touchable>
        ))}
      </div>
    </Scroller>
  )
})

const s: Record<string, React.CSSProperties> = {
  // Not in a swipe box like an episode row: it sizes to its content in the list.
  row: { ...sheet.row, flex: 'none', gap: u(30), paddingRight: u(36) },
  text: { flex: 1, minWidth: 0 },
  name: { fontSize: u(28), lineHeight: u(34), ...lines(2) },
  none: { color: 'var(--quiet)' },
  count: { fontSize: u(28), fontVariantNumeric: 'tabular-nums' },
}

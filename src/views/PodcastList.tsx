import type { PodcastRow } from '../types'
import Icon from '../ui/Icon'
import Scroller from '../ui/Scroller'
import { s as sheet } from '../ui/styles'
import Touchable from '../ui/Touchable'

interface Props {
  rows: PodcastRow[]       // buildPodcastRows: in the order they are listed
  loading: boolean
  error: string | null
  onOpen: (itemId: string) => void
}

/**
 * The picker's podcast level: one row per show, drawn like an episode row so the
 * two levels read as one list. The show holding the selected episode is lit and
 * carries the same play mark the episode does. A show with nothing on the device
 * stays listed, quieter, so it can still be opened for its history.
 */
export default function PodcastList({ rows, loading, error, onOpen }: Props) {
  const empty = rows.length === 0 && !loading && !error

  return (
    <Scroller style={sheet.list}>
      <div style={sheet.rows}>
        {loading && <div style={sheet.status}>Loading…</div>}
        {error && <div style={sheet.status}>{error}</div>}
        {empty && <div style={sheet.status}>No podcasts yet</div>}

        {rows.map(row => (
          <Touchable
            key={row.itemId}
            onClick={() => onOpen(row.itemId)}
            active={row.hasSelected}
            style={{ ...s.row, opacity: row.unplayed > 0 ? 'var(--o-full)' : 'var(--o-secondary)' }}
          >
            <img
              style={sheet.cover}
              src={row.coverUrl}
              alt=""
              draggable={false}
              onError={e => { (e.target as HTMLImageElement).style.visibility = 'hidden' }}
            />
            <div style={sheet.info}>
              <div style={sheet.epTitle}>{row.title}</div>
              <div style={sheet.epMeta}>
                {row.unplayed === 0
                  ? 'Nothing on the device'
                  : `${row.unplayed} unplayed${row.inProgress ? ' · in progress' : ''}`}
              </div>
            </div>
            <span style={sheet.mark}>
              {row.hasSelected && <Icon name="play" />}
            </span>
          </Touchable>
        ))}
      </div>
    </Scroller>
  )
}

const s: Record<string, React.CSSProperties> = {
  // Not in a swipe box like an episode row: it sizes to its content in the list.
  row: { ...sheet.row, flex: 'none' },
}

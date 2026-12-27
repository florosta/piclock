import type { PodcastRow } from '../types'
import Cover from '../ui/Cover'
import Icon from '../ui/Icon'
import ListStatus from '../ui/ListStatus'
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
 * two levels read as one list, the in-progress bar included. The show holding the selected episode is lit and
 * carries the same play mark the episode does. A show with nothing on the device
 * stays listed, quieter, so it can still be opened for its history.
 */
export default function PodcastList({ rows, loading, error, onOpen }: Props) {
  return (
    <Scroller style={sheet.list}>
      <div style={sheet.rows}>
        <ListStatus loading={loading} error={error} empty={rows.length === 0 ? 'No podcasts yet' : null} />

        {rows.map(row => (
          <Touchable
            key={row.itemId}
            onClick={() => onOpen(row.itemId)}
            active={row.hasSelected}
            style={s.row}
          >
            <Cover src={row.coverUrl} />
            <div style={sheet.info}>
              <div style={{ ...sheet.epTitle, opacity: row.unplayed > 0 ? 'var(--o-full)' : 'var(--o-secondary)' }}>
                {row.title}
              </div>
              <div style={sheet.epMeta}>
                {row.unplayed === 0 ? 'Nothing on the device' : `${row.unplayed} unplayed`}
              </div>
              {/* The episode rows' in-progress bar, at the show's latest started episode. */}
              {row.progress > 0 && (
                <div style={sheet.epProgress}>
                  <div style={{ ...sheet.epProgressFill, width: `${row.progress * 100}%` }} />
                </div>
              )}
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

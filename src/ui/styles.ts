import { STAGE } from '../config/clock'
import { CORNER } from '../lib/slab'
import { u } from './stage'

/** Style fragments shared across the panels, so that their rows, lines and labels match. */

/**
 * What a panel is made of, pressed or not. Its corners clip what is in it: a cover, a fill, the
 * pressed grey. A clipped box in a full column would shrink to nothing, so it may not.
 */
export const piece: React.CSSProperties = {
  background: 'var(--row)', borderRadius: u(CORNER), overflow: 'hidden', flexShrink: 0,
}

/** A row's height, and a cover's, which fills it. */
export const ROW = 108

/** One line, then cut short. */
export const cutShort: React.CSSProperties = {
  minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
}

/** So many lines, then cut short. */
export const lines = (most: number): React.CSSProperties => ({
  display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: most, overflow: 'hidden',
  overflowWrap: 'anywhere', textWrap: 'balance',
})

export const s: Record<string, React.CSSProperties> = {
  // What scrolls under the header: off the bottom of the screen, with the edge's space after the last.
  list: { flex: '0 1 auto', minHeight: 0, paddingBottom: u(STAGE.edge) },
  rows: { display: 'flex', flexDirection: 'column', gap: u(STAGE.gap) },
  // A line in place of a list. No block: it cannot be pressed.
  status: { padding: u(STAGE.inset), fontSize: u(34), color: 'var(--quiet)' },

  // A row, as high with one line of title as with two.
  row: { flex: 1, minWidth: 0, height: u(ROW), textAlign: 'left' },
  title: { fontSize: u(28), lineHeight: u(32), ...lines(2) },

  // A line of Settings: four fill the screen.
  line: {
    height: u(147), padding: `0 ${u(STAGE.inset)}`,
    display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: u(28),
    fontSize: u(36),
  },
  // Two by two, or side by side.
  pairs: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: u(STAGE.gap) },
  lineValue: { marginLeft: 'auto', fontVariantNumeric: 'tabular-nums' },
}

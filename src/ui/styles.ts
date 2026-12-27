/**
 * Style fragments shared across the sheets. Kept in their own module so every
 * sheet header, status line, label and section heading is literally the same
 * object rather than four near-identical copies that drift apart.
 */
// A row's meta line. The history row is already quiet at the row, so its meta
// line takes this as it is; an on-device row's adds its own opacity.
export const meta: React.CSSProperties = {
  fontSize: 'var(--t-xs)',
  marginTop: 'var(--s-1)',
  textAlign: 'left',
}

export const s: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed', inset: 0,
    background: 'rgba(0,0,0,0.72)',
    display: 'flex', alignItems: 'flex-end',
    zIndex: 10,
  },
  sheet: {
    width: '100%',
    background: 'var(--surface)',
    borderRadius: 'var(--r-lg) var(--r-lg) 0 0',
    maxHeight: '90vh',
    display: 'flex', flexDirection: 'column',
  },
  // The handle and the title bar together: a downward swipe on either closes.
  head: { flexShrink: 0, touchAction: 'none' },
  grip: {
    flexShrink: 0,
    paddingTop: 'var(--s-1)',
    display: 'flex', justifyContent: 'center',
  },
  gripBar: {
    width: '12vw', height: '0.5vw',
    borderRadius: '999px',
    background: 'var(--surface-track)',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--s-3)',
    // None on the right: the close button's own box already insets its mark.
    padding: '0 0 var(--s-1) var(--s-2)',
  },
  // The back arrow and the title. Takes what the actions leave, so a long title
  // (a show's name) ellipses rather than pushing the close button off.
  lead: { flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 'var(--s-1)' },
  title: {
    fontSize: 'var(--t-sm)',
    letterSpacing: 'var(--track-wide)',
    textTransform: 'uppercase',
    opacity: 'var(--o-secondary)',
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
  },
  actions: { display: 'flex', gap: 'var(--s-1)', alignItems: 'center', flexShrink: 0 },
  iconBtn: {
    background: 'none', border: 'none',
    fontSize: 'var(--t-lg)',
    width: 'var(--tap)', height: 'var(--tap)',
  },

  /* Shared content styles, so every sheet's rows and labels match */
  body: {
    flex: 1,
    padding: '0 var(--s-2) var(--s-2)',
    display: 'flex', flexDirection: 'column', gap: 'var(--s-2)',
  },
  status: {
    textAlign: 'center',
    opacity: 'var(--o-secondary)',
    padding: 'var(--s-3)',
    fontSize: 'var(--t-md)',
  },
  label: {
    fontSize: 'var(--t-xs)',
    opacity: 'var(--o-secondary)',
    letterSpacing: 'var(--track-label)',
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
    maxWidth: '100%',
  },
  sectionLabel: {
    fontSize: 'var(--t-xs)',
    opacity: 'var(--o-secondary)',
    letterSpacing: 'var(--track-wide)',
    textTransform: 'uppercase',
  },

  /* List rows: the episode list and the podcast list draw theirs the same */
  list: {
    flex: 1, minHeight: 0,
    padding: '0 var(--s-2) var(--s-2)',
  },
  rows: { display: 'flex', flexDirection: 'column', gap: 'var(--s-1)' },
  row: {
    flex: 1, minWidth: 0,
    display: 'flex', alignItems: 'center', gap: 'var(--s-2)',
    padding: 'var(--s-1) var(--s-2)',
    borderRadius: 'var(--r-md)',
    textAlign: 'left',
    opacity: 1,
  },
  cover: {
    width: '8vw', height: '8vw', borderRadius: 'var(--r-sm)',
    objectFit: 'cover', flexShrink: 0,
    background: 'var(--surface)',
  },
  info: { flex: 1, overflow: 'hidden', minWidth: 0 },
  epTitle: {
    fontSize: 'var(--t-md)',
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
    textAlign: 'left',
  },
  epMeta: { ...meta, opacity: 'var(--o-secondary)' },
  mark: {
    width: 'var(--t-lg)', fontSize: 'var(--t-lg)', flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  // The in-progress mark under a row's meta line: an episode's, or a show's.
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

import { useRef } from 'react'
import { STAGE } from '../config/clock'
import { useIdle } from '../hooks/useIdle'
import { useNewContentShield } from '../hooks/useNewContentShield'
import { useSwipe } from '../hooks/useSwipe'
import { CORNER } from '../lib/slab'
import Icon from './Icon'
import { u } from './stage'
import Touchable from './Touchable'

/**
 * The one panel, on the PanelField: a header as high as the side bar's top line, then round pieces
 * with gaps between them. What is under the header scrolls off the bottom of the screen. It closes by
 * its cross, by its key in the side bar, or untouched for a minute: one opened at night is not still
 * glowing in the morning. A swipe right goes back, or closes it if there is nowhere to go back to.
 */

const IDLE_CLOSE_MS = 60 * 1000  // well inside the backlight's 2 min dim

const HEAD = 72  // to the first row, level with the side bar's podcast

interface Props {
  title: string
  onClose: () => void
  /** A HeadToggle or HeadPlus, left of the cross. */
  actions?: React.ReactNode
  /** Up a level within the panel: the title and an arrow before it are then the key for it. */
  onBack?: () => void
  /** Names what is in the panel, where a tap can put something else under the finger and the title
   *  stays the same. */
  shown?: string
  children: React.ReactNode
}

export default function Sheet({ title, onClose, actions, onBack, shown, children }: Props) {
  useIdle(IDLE_CLOSE_MS, onClose)
  const panel = useRef<HTMLDivElement>(null)
  useNewContentShield(panel, `${title} ${shown}`)
  const swipe = useSwipe(way => { if (way === 'right') (onBack ?? onClose)() })
  const name = <span style={s.nameText}>{title}</span>

  return (
    <div ref={panel} data-panel onPointerDown={swipe} style={s.panel}>
      <div style={s.head}>
        <div style={s.left}>
          {onBack
            ? <Touchable aria-label={`Back, ${title}`} onClick={onBack} style={{ ...s.key, ...s.back }} pressStyle={s.pressed}>
                <Icon name="back" style={s.arrow} />
                {name}
              </Touchable>
            : <div style={s.name}>{name}</div>}
        </div>
        {actions}
        <Touchable data-cross aria-label="Close" onClick={onClose} style={{ ...s.key, ...s.close }} pressStyle={s.pressed}>
          <Icon name="close" style={s.cross} />
        </Touchable>
      </div>
      {children}
    </div>
  )
}

/** A word in the header that stays on or off. */
export function HeadToggle({ label, on, onClick, children }: {
  label: string
  on: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Touchable aria-label={label} aria-pressed={on} onClick={onClick} style={{ ...s.key, ...s.toggle }} pressStyle={s.pressed}>
      <span style={{ ...s.word, ...(on ? s.wordOn : {}) }}>{children}</span>
    </Touchable>
  )
}

/** The plus in the header: it opens what makes a new one. */
export function HeadPlus({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Touchable aria-label={label} onClick={onClick} style={{ ...s.key, ...s.toggle }} pressStyle={s.pressed}>
      <Icon name="plus" style={s.plus} />
    </Touchable>
  )
}

// The header's marks are 36 high, as the side bar's cog is, and stand flush with the rows below. An
// icon has space of its own around its shape: these are the sizes, and the shifts, that allow for it.
const s: Record<string, React.CSSProperties> = {
  // Down to the bottom of the screen, however little is in it: a swipe can begin anywhere.
  panel: {
    position: 'absolute', top: 0, left: u(STAGE.gap), right: u(STAGE.edge), height: '100%',
    display: 'flex', flexDirection: 'column', touchAction: 'pan-y',
  },
  head: { flexShrink: 0, display: 'flex', height: u(HEAD), marginRight: u(-STAGE.edge), fontSize: u(28) },
  // Takes what the keys leave, so that a long name is cut short and pushes none of them off.
  left: { flex: 1, minWidth: 0, display: 'flex' },
  name: { minWidth: 0, display: 'flex', alignItems: 'center', paddingTop: u(12) },
  nameText: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  // A touch far bigger than its mark: up to the top of the screen, down to the rows, and wide enough
  // that a finger never gets its neighbour.
  key: {
    width: u(96), height: '100%', paddingTop: u(12),
    background: 'none', borderRadius: `0 0 ${u(CORNER)} ${u(CORNER)}`,
    fontSize: 'inherit', fontWeight: 'inherit',
  },
  // No block, so no grey box: what is on the key dims.
  pressed: { opacity: 'var(--o-pressed)' },
  back: { width: 'auto', flexShrink: 1, minWidth: 0, gap: u(24), marginLeft: u(-STAGE.gap), padding: `${u(12)} ${u(24)} 0 ${u(STAGE.gap)}` },
  arrow: { fontSize: u(43.2), margin: `0 ${u(-18)} 0 ${u(-5.4)}` },
  close: { justifyContent: 'flex-end', paddingRight: u(STAGE.edge) },
  cross: { fontSize: u(41.2), marginRight: u(-2.6) },
  // A gap on each side of its touch; the padding keeps its mark 102 from the cross, middle to middle.
  toggle: { margin: `0 ${u(STAGE.gap)}`, paddingLeft: u(24) },
  plus: { fontSize: u(48) },
  word: { height: u(36), lineHeight: u(36), padding: `0 ${u(16)}`, borderRadius: u(18), color: 'var(--quiet)' },
  wordOn: { background: 'var(--ink)', color: 'var(--ground)' },
}

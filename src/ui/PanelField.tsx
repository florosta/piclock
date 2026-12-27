import { Fragment } from 'react'
import { STAGE } from '../config/clock'
import PanelColour from './PanelColour'
import { slideIn, u } from './stage'

/** Beside the side bar, once that has moved to the left: the ground the panels are on. It slides in and out. */
export default function PanelField({ open, visit, inColour, still, children }: {
  open: boolean
  /** Another number starts what is in it afresh; the field itself stays, so that a swap does not slide. */
  visit: number
  /** In the clock's colours, not black and white. */
  inColour: boolean
  /** The clock holds still, and so do the colours here. */
  still: boolean
  children: React.ReactNode
}) {
  // On its way out it takes no more touches.
  const touches = open ? 'auto' : 'none'
  return (
    <div style={s.root}>
      <div style={s.stage}>
        <div className="slides" style={{ ...s.field, ...(inColour ? {} : s.blackAndWhite), ...slideIn(open), pointerEvents: touches }}>
          <PanelColour on={inColour} still={still}>
            <Fragment key={visit}>{children}</Fragment>
          </PanelColour>
        </div>
      </div>
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  root: {
    position: 'fixed', inset: 0, zIndex: 10, pointerEvents: 'none',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  stage: { position: 'relative', overflow: 'hidden', flexShrink: 0, width: u(STAGE.width), height: u(STAGE.height) },
  field: {
    position: 'absolute', top: 0, bottom: 0, left: u(STAGE.bar + STAGE.gap), right: 0,
    fontWeight: 500,
  },
  blackAndWhite: { background: 'var(--ground)', color: 'var(--ink)' },
}

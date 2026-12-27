import { Fragment } from 'react'
import { STAGE } from '../config/clock'
import { slideIn, u } from './stage'

/** Beside the side bar, once that has moved to the left: the ground the panels are on. It slides in and out. */
export default function PanelField({ open, visit, children }: {
  open: boolean
  /** Another number starts what is in it afresh; the field itself stays, so that a swap does not slide. */
  visit: number
  children: React.ReactNode
}) {
  // On its way out it takes no more touches.
  const touches = open ? 'auto' : 'none'
  return (
    <div style={s.root}>
      <div style={s.stage}>
        <div className="slides" style={{ ...s.field, ...slideIn(open), pointerEvents: touches }}>
          <Fragment key={visit}>{children}</Fragment>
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
    background: 'var(--ground)', color: 'var(--ink)', fontWeight: 500,
  },
}

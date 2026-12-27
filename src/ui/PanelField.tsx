import { Fragment } from 'react'
import { STAGE } from '../config/clock'
import PanelColour from './PanelColour'
import { centred, slideIn, stageBox, u } from './stage'

/** Beside the side bar, once that has moved to the left: the ground the panels are on. It slides in and out. */
export default function PanelField({ open, visit, inColour, night, still, children }: {
  open: boolean
  /** Another number starts what is in it afresh; the field itself stays, so that a swap does not slide. */
  visit: number
  /** In the clock's colours, not black and white. */
  inColour: boolean
  /** The clock is drawn fainter, and so are they. In black and white they are not: they are for reading. */
  night: boolean
  /** The clock holds still, and so do the colours here. */
  still: boolean
  children: React.ReactNode
}) {
  // On its way out it takes no more touches.
  const touches = open ? 'auto' : 'none'
  return (
    <div style={s.root}>
      <div style={s.stage}>
        <div className="slides" style={{ ...s.field, ...slideIn(open), pointerEvents: touches }}>
          <PanelColour on={inColour} night={night} still={still}>
            <Fragment key={visit}>{children}</Fragment>
          </PanelColour>
        </div>
      </div>
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  root: {
    ...centred, position: 'fixed', inset: 0, zIndex: 10, pointerEvents: 'none',
  },
  stage: { ...stageBox, overflow: 'hidden' },
  field: {
    position: 'absolute', top: 0, bottom: 0, left: u(STAGE.bar + STAGE.gap), right: 0,
    fontWeight: 500,
  },
}

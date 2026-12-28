import { memo } from 'react'
import { STAGE } from '../config/clock'
import { slabPath } from '../lib/slab'
import type { Box } from '../lib/slab'

interface Props {
  /** Four digits, each named by its place in the time. */
  digits: number[]
  /** Where each is, in the stage's units. */
  boxes: Box[]
  /** How thick their cuts are. */
  gap: number
}

/** The time in Slab, over the whole stage, in the colour of the text around it. */
function SlabTime({ digits, boxes, gap }: Props) {
  return (
    <svg viewBox={`0 0 ${STAGE.width} ${STAGE.height}`} style={s.root} aria-hidden>
      {boxes.map((box, place) => (
        <path key={place} d={slabPath(digits[place], box, gap)} fill="currentColor" fillRule="evenodd" />
      ))}
    </svg>
  )
}

// The clock draws again each second, but the numbers only when they change or move.
export default memo(SlabTime)

const s: Record<string, React.CSSProperties> = {
  root: { display: 'block', width: '100%', height: '100%' },
}

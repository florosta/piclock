import type { ClockFace } from '../config/clockFaces'

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * The time drawn in a clock face: the clock, the ringing alarm and the picker's tiles.
 * `size` is a type token. The line's height follows the token and never the face, so
 * changing face moves nothing around it.
 */
export default function ClockTime({ face, at, size, lineHeight = 0.8, style }: {
  face: ClockFace
  at: Date
  size: string
  /** Against `size`. The tallest face's ink is 1.06 of it, so runs past the line: leave room. */
  lineHeight?: number
  style?: React.CSSProperties
}) {
  const [right, down] = face.nudge
  return (
    <div style={{
      fontFamily: `'${face.font}', var(--font)`,
      fontSize: `calc(${size} * ${face.scale})`,
      letterSpacing: `${face.track}em`,
      marginRight: `${-face.track}em`,
      lineHeight: `calc(${size} * ${lineHeight})`,
      transform: `translate(${right}em, ${down}em)`,
      whiteSpace: 'nowrap',
      // The nudge draws this above its neighbours, and the glyphs' box is taller than the
      // line: without this it takes the taps meant for the settings button.
      pointerEvents: 'none',
      ...style,
    }}>
      {pad(at.getHours())}:{pad(at.getMinutes())}
    </div>
  )
}

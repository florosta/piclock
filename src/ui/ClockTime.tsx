import type { ClockFace } from '../config/clockFaces'
import { useFittedText } from '../hooks/useFittedText'
import type { Box } from '../lib/fitInk'

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * The time drawn in a clock face: the clock, the ringing alarm and the picker's tiles.
 * `size` is a type token. The line's height follows the token and never the face, so
 * changing face moves nothing around it. With `fill`, each time is drawn as large as fits.
 */
export default function ClockTime({ face, at, size, lineHeight = 0.8, fill, pulse, style }: {
  face: ClockFace
  at: Date
  size: string
  /** Against `size`. The tallest face's ink is 1.06 of it, so runs past the line: leave room. */
  lineHeight?: number
  /** In vw. The ink fills this, and `size` is only for the line and until the font loads. */
  fill?: Box
  /** The colon swells and fades every 2 s. It is dim either way. */
  pulse?: boolean
  style?: React.CSSProperties
}) {
  const hours = pad(at.getHours())
  const minutes = pad(at.getMinutes())
  const text = `${hours}:${minutes}`
  const fitted = useFittedText(text, face, fill)
  const right = fitted?.right ?? face.nudge[0]
  const down = face.nudge[1]
  return (
    <div style={{
      fontFamily: `'${face.font}', var(--font)`,
      fontSize: fitted ? `${fitted.size}vw` : `calc(${size} * ${face.scale})`,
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
      {hours}<span className={pulse ? 'colon colon-pulse' : 'colon'}>:</span>{minutes}
    </div>
  )
}

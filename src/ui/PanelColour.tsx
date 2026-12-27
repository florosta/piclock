import { STAGE } from '../config/clock'
import { useNow } from '../hooks/useNow'
import { fillAt } from '../lib/fill'
import { inPair, toPx, u } from './stage'

/**
 * The panels in the clock's colours. A panel is drawn once, white on black, and a filter makes it a
 * mask: where it is white there is ink, where it is black the ground behind it shows. Both change
 * colour at the line that rises up the clock.
 */

const FILTER = 'panel-ink'

export default function PanelColour({ on, night, still, children }: {
  /** Off, there is no filter, and the panel is in the page's black and white. */
  on: boolean
  /** Fainter, as the clock is. */
  night: boolean
  /** Nothing rises, as on the clock. */
  still: boolean
  children: React.ReactNode
}) {
  return (
    <>
      {on && <Colours night={night} still={still} />}
      {/* There in both, so that the switch, which is in a panel, does not start the panel afresh. */}
      <div className="shades" style={{ ...s.whole, ...(on ? asMask : s.blackAndWhite) }}>{children}</div>
    </>
  )
}

// Its ground is black, not clear: the filter reads how light a thing is, and the edges of letters
// need the black.
const asMask = { ...inPair({ ground: '#000', ink: '#fff' }), filter: `url(#${FILTER})` }

// What --o-night comes to over the page's black. Not an opacity: the numbers would show through.
const faint = (colour: string) =>
  `color-mix(in srgb, ${colour} calc(var(--o-night) * 100%), var(--ground))`

/** Behind the panel: the ground in both colours, and the filter with the ink in both. */
function Colours({ night, still }: { night: boolean; still: boolean }) {
  const { above, below, line } = fillAt(useNow(), still)
  const drawn = night ? faint : (colour: string) => colour
  const size = { x: 0, y: 0, width: toPx(STAGE.width), height: toPx(STAGE.height) }
  return (
    <>
      <div style={{ ...s.whole, background: `linear-gradient(${drawn(above.ground)} ${u(line)}, ${drawn(below.ground)} 0)` }} />
      <svg width="0" height="0" style={s.filter} aria-hidden>
        {/* The inks are floods, not sums on each channel, so that a screen with more colours than
            sRGB gets the same ones as everywhere else. In pixels, not in shares of the box: to
            Chromium the box is as long as all that scrolls in it. */}
        <filter id={FILTER} filterUnits="userSpaceOnUse" {...size} colorInterpolationFilters="sRGB">
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  .2126 .7152 .0722 0 0" result="mask" />
          <feFlood style={{ floodColor: drawn(below.ink) }} result="below" />
          <feFlood style={{ floodColor: drawn(above.ink) }} {...size} height={toPx(line)} result="above" />
          <feMerge><feMergeNode in="below" /><feMergeNode in="above" /></feMerge>
          <feComposite in2="mask" operator="in" />
        </filter>
      </svg>
    </>
  )
}

const s: Record<string, React.CSSProperties> = {
  whole: { position: 'absolute', inset: 0 },
  blackAndWhite: { background: 'var(--ground)', color: 'var(--ink)' },
  filter: { position: 'absolute' },
}

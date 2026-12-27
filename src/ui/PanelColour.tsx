import { useLayoutEffect, useRef, useState } from 'react'
import { STAGE } from '../config/clock'
import { PANEL_TONES } from '../config/colours'
import { useNow } from '../hooks/useNow'
import { mix } from '../lib/colours'
import { fillAt } from '../lib/fill'

/**
 * The panels in the clock's colours. A panel is drawn once, white on black, and a filter makes it a
 * mask: where it is white there is ink, where it is black the ground behind it shows. Both change
 * colour at the line that rises up the clock.
 */

const FILTER = 'panel-ink'

const tone = (inkShare: number) => mix('#000000', '#ffffff', inkShare)

export default function PanelColour({ on, still, children }: {
  /** Off, there is no filter and nothing here is seen. */
  on: boolean
  /** Nothing rises, as on the clock. */
  still: boolean
  children: React.ReactNode
}) {
  return (
    <>
      {on && <Colours still={still} />}
      {/* There in both, so that the switch, which is in a panel, does not start the panel afresh. */}
      <div style={{ ...s.whole, ...(on ? asMask : {}) }}>{children}</div>
    </>
  )
}

const asMask = {
  '--ground': tone(0),
  '--ink': tone(1),
  '--row': tone(PANEL_TONES.row),
  '--row-key': tone(PANEL_TONES.rowKey),
  '--quiet': tone(PANEL_TONES.quiet),
  '--quiet-on': tone(PANEL_TONES.quietOn),
  // Not left clear: the filter reads how light a thing is, and the edges of letters need the black.
  background: 'var(--ground)',
  color: 'var(--ink)',
  filter: `url(#${FILTER})`,
} as React.CSSProperties

/** Behind the panel: the ground in both colours, and the filter with the ink in both. */
function Colours({ still }: { still: boolean }) {
  const { above, below, rows } = fillAt(useNow(), still)
  const line = 1 - rows * STAGE.row / STAGE.height
  const turn = `${line * 100}%`
  const { ref, width, height } = useSize()
  return (
    <>
      <div ref={ref} style={{ ...s.whole, background: `linear-gradient(${above.ground} ${turn}, ${below.ground} ${turn})` }} />
      <svg width="0" height="0" style={s.filter} aria-hidden>
        {/* The inks are floods, not sums on each channel, so that a screen with more colours than
            sRGB gets the same ones as everywhere else. In pixels, not in shares of the box: to
            Chromium the box is as long as all that scrolls in it. */}
        <filter id={FILTER} filterUnits="userSpaceOnUse" x="0" y="0" width={width} height={height} colorInterpolationFilters="sRGB">
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  .2126 .7152 .0722 0 0" result="mask" />
          <feFlood floodColor={below.ink} result="below" />
          <feFlood floodColor={above.ink} x="0" y="0" width={width} height={line * height} result="above" />
          <feMerge><feMergeNode in="below" /><feMergeNode in="above" /></feMerge>
          <feComposite in2="mask" operator="in" />
        </filter>
      </svg>
    </>
  )
}

/** An element's size in pixels, kept up with the window's. */
function useSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const element = ref.current!
    const measure = () => {
      const { width, height } = getComputedStyle(element)  // not cut to whole pixels, nor moved by a slide
      setSize({ width: parseFloat(width), height: parseFloat(height) })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { ref, ...size }
}

const s: Record<string, React.CSSProperties> = {
  whole: { position: 'absolute', inset: 0 },
  filter: { position: 'absolute' },
}

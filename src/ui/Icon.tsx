/**
 * The single icon set — solid marks only.
 *
 * Every icon is a filled silhouette in `currentColor` on one 24×24 grid. There
 * are no strokes anywhere.
 *
 * Solid rather than outlined, as the numbers and blocks around them are. It also
 * survives the backlight at night, 1 of 31, where thin strokes go muddy.
 *
 * Default size is `1em`, so without a `size` an icon is as big as the text it is with.
 */

export type IconName =
  | 'volumeDown' | 'volumeUp'
  | 'close' | 'moon' | 'check' | 'plus' | 'minus' | 'trash'
  | 'back'
  | 'bulb' | 'plug'
  | 'sun'

const PATHS: Record<IconName, React.ReactNode> = {
  // ── volume: cone plus filled arc bands, computed as annulus sectors ────
  volumeDown: <>
    <path d="M2.6 9h4.3l5.5-4.8v15.6L6.9 15H2.6z" />
    <path d="M15.39 5.71A9.4 9.4 0 0 1 15.39 18.29L14.05 17.09A7.6 7.6 0 0 0 14.05 6.91Z" />
  </>,
  volumeUp: <>
    <path d="M2.6 9h4.3l5.5-4.8v15.6L6.9 15H2.6z" />
    <path d="M15.39 5.71A9.4 9.4 0 0 1 15.39 18.29L14.05 17.09A7.6 7.6 0 0 0 14.05 6.91Z" />
    <path d="M18.06 3.3A13 13 0 0 1 18.06 20.7L16.72 19.49A11.2 11.2 0 0 0 16.72 4.51Z" />
  </>,

  // ── controls ───────────────────────────────────────────────────────────
  close: <path d="m5 1.5 7 7 7-7L22.5 5l-7 7 7 7-3.5 3.5-7-7-7 7L1.5 19l7-7-7-7z" />,
  moon: <path transform="translate(.5 -.5)" d="M20.4 14.6A8.8 8.8 0 0 1 9.4 3.6 9 9 0 1 0 20.4 14.6z" />,
  check: <path d="m9.5 18.8-5.9-5.9 2.2-2.2 3.7 3.7 8.7-8.7 2.2 2.2z" />,
  plus: <path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z" />,
  minus: <path d="M3 9.5h18v5H3z" />,
  trash: <path d="M9 2h6v2h6v4H3V4h6zM4.5 10h15v12h-15z" />,
  // Up a level: a triangle pointing left.
  back: <path d="M14 2v20L3 12z" />,

  // ── entities ───────────────────────────────────────────────────────────
  bulb: <path d="M12 1.8a6.9 6.9 0 0 0-3.9 12.6v2.9h7.8v-2.9A6.9 6.9 0 0 0 12 1.8zM8.9 18.5h6.2v1.5H8.9zm.6 3h5v1.1h-5z" />,
  plug: <path d="M7 1.5h3V7h4V1.5h3V7h2.5v5.5A6 6 0 0 1 14 18.2V22.5h-4v-4.3a6 6 0 0 1-5.5-5.7V7H7z" />,
  // ── other ──────────────────────────────────────────────────────────────
  sun: <>
    <circle cx="12" cy="12" r="5.2" />
    <path d="M10.6 1h2.8v3.4h-2.8zm0 18.6h2.8V23h-2.8zM1 10.6h3.4v2.8H1zm18.6 0H23v2.8h-3.4zM3.5 5.5l2-2 2.4 2.4-2 2zm12.6 12.6 2-2 2.4 2.4-2 2zM18.5 3.5l2 2-2.4 2.4-2-2zM5.9 16.1l2 2-2.4 2.4-2-2z" />
  </>,
}

interface Props {
  name: IconName
  /** Any CSS length. */
  size?: string | number
  style?: React.CSSProperties
}

export default function Icon({ name, size = '1em', style }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      fill="currentColor"
      stroke="none"
      style={{ display: 'block', flexShrink: 0, ...style }}
    >
      {PATHS[name]}
    </svg>
  )
}

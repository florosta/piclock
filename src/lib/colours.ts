// Which colours a minute has, and the sums on them.
import { COLOURS, LIGHT_COLOURS, type Pair } from '../config/colours.ts'

/** The minute's colours. The loop divides into a day, so 1440 is midnight again. */
export function pairAt(minute: number): Pair {
  return COLOURS[minute % COLOURS.length]
}

/** The minute's colours for a still face: a light one, under near-black numbers. */
export function stillPairAt(minute: number): Pair {
  return LIGHT_COLOURS[minute % LIGHT_COLOURS.length]
}

// '#rrggbb' as three numbers, 0–255.
const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))

// WCAG relative luminance.
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map(c => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

/** The pair with the darker colour as its ground. */
export function darkBehind(pair: Pair): Pair {
  return luminance(pair.ground) <= luminance(pair.ink) ? pair : { ground: pair.ink, ink: pair.ground }
}

/** `a` with this share of `b` in it, mixed in sRGB as CSS color-mix(in srgb) does. */
export function mix(a: string, b: string, by: number): string {
  const other = channels(b)
  return '#' + channels(a)
    .map((c, i) => Math.round(c + (other[i] - c) * by).toString(16).padStart(2, '0'))
    .join('')
}

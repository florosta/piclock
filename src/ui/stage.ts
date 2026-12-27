import { SLIDE_MS, STAGE } from '../config/clock'
import type { Pair } from '../config/colours'

/** A length in the stage's own units (config/clock.ts). */
export function u(units: number) { return `calc(var(--u) * ${units})` }

/** The same length now, in px: --u (index.css) for scripts. */
export function toPx(units: number) {
  return units * Math.min(window.innerWidth / STAGE.width, window.innerHeight / STAGE.height)
}

/** What fills the screen, with the stage in its middle; and the stage. */
export const centred = { display: 'flex', alignItems: 'center', justifyContent: 'center' } as const
export const stageBox = {
  position: 'relative', flexShrink: 0, width: u(STAGE.width), height: u(STAGE.height),
} as const

/** What is drawn in two colours of its own, from its background up. */
export function inPair({ ground, ink }: Pair) {
  return { '--ground': ground, '--ink': ink, background: 'var(--ground)', color: 'var(--ink)' } as React.CSSProperties
}

/** How the side bar, the numbers and the panels slide, together. With the class `slides`. */
export const SLIDING = `transform ${SLIDE_MS}ms cubic-bezier(0.215, 0.61, 0.355, 1)`

/** In its place, or off to the right by all of its width: there it can be neither pressed nor read. */
export function slideIn(shown: boolean): React.CSSProperties {
  return {
    transform: shown ? 'translateX(0)' : 'translateX(100%)',
    visibility: shown ? 'visible' : 'hidden',
    transition: `${SLIDING}, visibility 0s ${shown ? 0 : SLIDE_MS}ms`,
  }
}

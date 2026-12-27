import { SLIDE_MS } from '../config/clock'

/** A length in the stage's own units (config/clock.ts). */
export function u(units: number) { return `calc(var(--u) * ${units})` }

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

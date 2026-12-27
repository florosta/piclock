export const NEAR_BLACK = '#0a0a0a'
export const WARM_WHITE = '#f6eedd'

export interface Pair { ground: string; ink: string }

// Chosen in OKLCH: light 0.845, bright 0.72, deep 0.41. The order is the loop the minutes run
// through, each colour far from the next.
const LOOP: readonly (readonly ['light' | 'bright' | 'deep', string])[] = [
  ['bright', '#4dc066'], ['bright', '#7e9fff'], ['deep', '#8a1714'], ['light', '#78e3cc'],
  ['deep', '#722272'], ['light', '#b7cbff'], ['bright', '#9cb10d'], ['bright', '#b28bfd'],
  ['light', '#e9c979'], ['bright', '#04b0fb'], ['light', '#ffbc89'], ['deep', '#01555e'],
  ['light', '#feb8ae'], ['deep', '#56308f'], ['bright', '#04bfa5'], ['light', '#f2b4ef'],
  ['deep', '#005076'], ['bright', '#fb7668'], ['bright', '#07b9cd'], ['bright', '#ef861b'],
  ['light', '#96d5ff'], ['deep', '#84154a'], ['light', '#c6d686'], ['bright', '#db7bd8'],
  ['light', '#9cdfa5'], ['bright', '#f373a4'], ['light', '#6fdff0'], ['deep', '#015b21'],
  ['light', '#d3c0ff'], ['bright', '#cb9e01'], ['deep', '#28409a'], ['light', '#ffb3cc'],
]

const toned = LOOP.map(([tone, ground]) =>
  ({ tone, pair: { ground, ink: tone === 'deep' ? WARM_WHITE : NEAR_BLACK } }))

export const COLOURS: readonly Pair[] = toned.map(({ pair }) => pair)
export const LIGHT_COLOURS: readonly Pair[] = toned.filter(({ tone }) => tone === 'light').map(({ pair }) => pair)

/** A panel row's step towards the ink. */
export const ROW_STEP = 0.1
/** Quiet text's opacity. */
export const QUIET = 0.85

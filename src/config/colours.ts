export const NEAR_BLACK = '#0a0a0a'
export const WARM_WHITE = '#f6eedd'

export interface Pair { ground: string; ink: string }

// Chosen in OKLCH, each the strongest its hue gives with numbers that still read; the light ones
// are the lighter half of those under black. The order is the loop the minutes run through: black
// and white numbers take turns, and each colour is far from the last two.
const LOOP: readonly (readonly ['light' | 'bright' | 'deep', string])[] = [
  ['bright', '#bb7fff'], ['deep', '#215b00'], ['bright', '#7099ff'], ['deep', '#9e004a'],
  ['light', '#04eafe'], ['deep', '#5e22c9'], ['bright', '#ff8c03'], ['deep', '#0048b0'],
  ['bright', '#ff5eb1'], ['deep', '#035765'], ['bright', '#ff6e6a'], ['deep', '#005a41'],
  ['light', '#ff83fd'], ['deep', '#015189'], ['light', '#ffbc19'], ['deep', '#7a05b5'],
  ['light', '#22ffc4'], ['deep', '#96006f'], ['light', '#9bfe65'], ['deep', '#3333cf'],
  ['light', '#fdeb03'], ['deep', '#8d0193'], ['bright', '#2dc2ff'], ['deep', '#a00013'],
]

const toned = LOOP.map(([tone, ground]) =>
  ({ tone, pair: { ground, ink: tone === 'deep' ? WARM_WHITE : NEAR_BLACK } }))

export const COLOURS: readonly Pair[] = toned.map(({ pair }) => pair)
export const LIGHT_COLOURS: readonly Pair[] = toned.filter(({ tone }) => tone === 'light').map(({ pair }) => pair)

/** The alarm's Snooze key: its step from the ground towards the ink. */
export const KEY_STEP = 0.18
/** A panel row's step towards the ink. */
export const ROW_STEP = 0.1
/** Quiet text's opacity. */
export const QUIET = 0.85

/** A panel in colour: each tone's share of the ink, the rest of it ground. In black and white they
 *  are in index.css; here the lesser text needs more ink to read on a row in every colour. */
export const PANEL_TONES = {
  row: 0.14,
  rowKey: 0.27,
  quiet: 0.93,
  quietOn: 0.15,  // on a piece that is lit
}

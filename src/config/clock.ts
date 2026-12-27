// The clock's own space: the face is drawn in it and scaled to the screen.
export const STAGE = {
  width: 1280,
  height: 720,
  row: 12,   // one a second: every straight edge across a number is on one
  edge: 24,
  gap: 12,
  bar: 396,  // the side bar's share of the width
}

// With the side bar in black and white, the numbers give up this much more when it is open, to the
// black behind it, which starts an edge to the left of its blocks.
export const BLACK_ROOM = 36

export const GLIDE_MS = 380          // the numbers move to their new places
export const SWAP_MS = 50            // into a glide, when the digits change: 0.35 of the way there
export const SLIDE_MS = 300          // the side bar opens and closes
export const BAR_CLOSE_MS = 6000     // untouched, with nothing playing

// Past the place in the podcast's controls, the ink's opacity: PALE over what will play, FAINT over
// what will not. No more than PALE, or the ink on it loses its contrast of 4.5 on some colours.
export const PALE = 0.2
export const FAINT = 0.07

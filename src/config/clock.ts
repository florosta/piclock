// The clock's own space: the face is drawn in it and scaled to the screen.
export const STAGE = {
  width: 1280,
  height: 720,
  row: 12,   // one a second: every straight edge across a number is on one
  edge: 24,
  gap: 12,
  bar: 390,  // the side bar's share of the width
}

export const GLIDE_MS = 380          // the numbers move to their new places
export const SWAP_MS = 50            // into a glide, when the digits change: 0.35 of the way there
export const SLIDE_MS = 300          // the side bar opens and closes
export const BAR_CLOSE_MS = 6000     // untouched, with nothing playing

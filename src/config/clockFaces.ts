/**
 * The fonts the clock and the ringing alarm can be drawn in; index.css loads them.
 *
 * The numbers are measured from the glyphs over all 1,440 times of day, not judged by
 * eye. To add a face: measure the ink of its widest time, and scale that to Alien Block's
 * width (3.48em), which fills the screen edge to edge.
 */
export interface ClockFace {
  id: string
  label: string
  /** The font-family, as index.css names it. */
  font: string
  /** Size against Alien Block at the same type token: its widest time is as wide as Alien Block. */
  scale: number
  /** Letter spacing, em. */
  track: number
  /** Moves the ink to the middle of its line, em: right, down. */
  nudge: readonly [number, number]
}

export const CLOCK_FACES: readonly ClockFace[] = [
  // Its glyphs are drawn wider than their advance width, so at this tracking they
  // nearly fuse into one slab: that is the look, not a bug.
  { id: 'alien-block', label: 'Alien Block', font: 'Alien Block', scale: 1, track: 0.05, nudge: [0, 0] },
  { id: 'danfo', label: 'Danfo', font: 'Danfo', scale: 1.255, track: 0, nudge: [0, -0.042] },
  { id: 'modak', label: 'Modak', font: 'Modak', scale: 1.333, track: 0, nudge: [0, 0.078] },
  { id: 'lavender-waffles', label: 'LavenderWaffles', font: 'LavenderWaffles', scale: 1.377, track: 0, nudge: [0.025, -0.275] },
  { id: 'confu', label: 'Confu', font: 'Confu', scale: 0.946, track: 0, nudge: [0, 0.038] },
  { id: 'qesper-display', label: 'Qesper Display', font: 'Qesper Display', scale: 0.829, track: 0, nudge: [0, -0.179] },
  { id: 'x5y8px-nega-clip', label: 'x5y8pxNegaClip', font: 'x5y8pxNegaClip', scale: 1.21, track: 0, nudge: [-0.062, 0.063] },
  { id: 'kalem-kesik', label: 'Kalem Kesik', font: 'Kalem Kesik', scale: 0.935, track: 0, nudge: [0, -0.112] },
]

/** The face with this id, or the default: the stored id may be missing, or name a face since removed. */
export const findClockFace = (id: string | null): ClockFace =>
  CLOCK_FACES.find(face => face.id === id) ?? CLOCK_FACES[0]

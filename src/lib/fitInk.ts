/** Where some text's ink is, in em: out from the start of its baseline, as a canvas measures it. */
export interface Ink {
  left: number
  right: number
  ascent: number
  descent: number
  /** The width it is laid out at, which its ink may fall short of or overrun. */
  advance: number
}

export interface Box { width: number; height: number }

/**
 * The font size at which the ink fills the box, by width if it can and by height if that
 * comes first, in the box's unit; and how far right to move it, in em, to centre the ink
 * and not the layout.
 */
export function fitInk(ink: Ink, box: Box): { size: number; right: number } {
  return {
    size: Math.min(box.width / (ink.left + ink.right), box.height / (ink.ascent + ink.descent)),
    right: (ink.advance - (ink.right - ink.left)) / 2,
  }
}

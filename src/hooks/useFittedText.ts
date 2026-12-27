import { useEffect, useMemo, useState } from 'react'
import type { ClockFace } from '../config/clockFaces'
import { fitInk } from '../lib/fitInk'
import type { Box, Ink } from '../lib/fitInk'

const EM = 200  // px to measure at: large, so rounding does not show

let context: CanvasRenderingContext2D | null = null

function measureInk(text: string, font: string, track: number): Ink | null {
  context ??= document.createElement('canvas').getContext('2d')
  if (!context) return null
  context.font = font
  context.letterSpacing = `${track * EM}px`
  const m = context.measureText(text)
  return {
    left: m.actualBoundingBoxLeft / EM,
    right: m.actualBoundingBoxRight / EM,
    ascent: m.actualBoundingBoxAscent / EM,
    descent: m.actualBoundingBoxDescent / EM,
    advance: m.width / EM - track,
  }
}

/**
 * How to draw this text in this face so its ink fills the box (see fitInk). Null with no
 * box, or until the font has loaded: measuring sooner would measure the fallback font.
 */
export function useFittedText(text: string, face: ClockFace, box?: Box) {
  const font = `${EM}px '${face.font}'`
  const [loadedFont, setLoadedFont] = useState<string | null>(null)
  const wanted = box !== undefined

  useEffect(() => {
    if (!wanted) return
    let current = true
    document.fonts.load(font, '0123456789:')
      .then(fonts => { if (current && fonts.length > 0) setLoadedFont(font) })
      .catch(() => {})
    return () => { current = false }
  }, [font, wanted])

  const width = box?.width
  const height = box?.height
  return useMemo(() => {
    if (loadedFont !== font || width === undefined || height === undefined) return null
    const ink = measureInk(text, font, face.track)
    return ink && fitInk(ink, { width, height })
  }, [loadedFont, font, width, height, face.track, text])
}

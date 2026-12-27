import type { Limit } from '../config/settings.ts'
import { dragTo } from './holdDrag.ts'

/** Where a value is once a finger has gone `dx` px from where it landed: `width` px is the whole range. */
export function slidTo(from: number, dx: number, width: number, { min, max, step }: Limit): number {
  const along = dragTo({ from: from - min, dx, width, duration: max - min })
  return min + Math.round(along / step) * step
}

/** How much of a slider is filled, 0 to 1. */
export const filled = (value: number, { min, max }: Limit): number => (value - min) / (max - min)

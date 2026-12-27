// Drawn like the numbers, in the stage's own units: solid, and on the rows but for the cog.
const MARKS = {
  play: { w: 60, h: 84, d: 'M0 0L72 42L0 84Z' },
  pause: { w: 60, h: 84, d: 'M0 0H24V84H0ZM36 0H60V84H36Z' },
  rewind: { w: 84, h: 60, d: 'M36 0V60L0 30ZM84 0V60L48 30Z' },
  house: { w: 84, h: 60, d: 'M42 0L84 36H72V60H48V36H36V60H12V36H0Z' },
  settings: { w: 36, h: 36, d: 'M15.00 5.87L15.00 0.00L21.00 0.00L21.00 5.87A12.5 12.5 0 0 1 24.46 7.30L28.61 3.15L32.85 7.39L28.70 11.54A12.5 12.5 0 0 1 30.13 15.00L36.00 15.00L36.00 21.00L30.13 21.00A12.5 12.5 0 0 1 28.70 24.46L32.85 28.61L28.61 32.85L24.46 28.70A12.5 12.5 0 0 1 21.00 30.13L21.00 36.00L15.00 36.00L15.00 30.13A12.5 12.5 0 0 1 11.54 28.70L7.39 32.85L3.15 28.61L7.30 24.46A12.5 12.5 0 0 1 5.87 21.00L0.00 21.00L0.00 15.00L5.87 15.00A12.5 12.5 0 0 1 7.30 11.54L3.15 7.39L7.39 3.15L11.54 7.30A12.5 12.5 0 0 1 15.00 5.87ZM18 12A6 6 0 0 0 18 24A6 6 0 0 0 18 12Z' },
  moon: { w: 72, h: 72, d: 'M36 0A36 36 0 1 0 72 36A27 27 0 1 1 36 0Z' },
  cross: { w: 72, h: 72, d: 'M0 12L12 0L36 24L60 0L72 12L48 36L72 60L60 72L36 48L12 72L0 60L24 36Z' },
}

/** One of the Slab face's icons, its middle at (cx, cy) in the drawing it is in. */
export default function Mark({ name, cx, cy }: { name: keyof typeof MARKS; cx: number; cy: number }) {
  const { w, h, d } = MARKS[name]
  return <path transform={`translate(${cx - w / 2} ${cy - h / 2})`} fillRule="evenodd" d={d} />
}

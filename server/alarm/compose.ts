/**
 * Writes the day's alarm: the date rolls the dice, the rules throw out what
 * would sound wrong, the weather decides how it is played. Pure and
 * deterministic: the same day always gives the same piece.
 *
 * Notes are steps of a major scale (0 = the home note, 7 = an octave up),
 * tuned in pure ratios.
 */

export interface Day {
  date: string                 // "2026-12-30", the alarm's local date
  sky?: string                 // HA weather condition
  temperature?: number         // °C outside
  dark?: boolean               // the alarm goes off before sunrise
}

export type Chord = 'I' | 'iii' | 'IV' | 'V' | 'vi'
type Metre = 3 | 4 | 6
type Layer = 'tune' | 'bass' | 'accompaniment'
type Texture = typeof TEXTURES[number]
type Rng = () => number
/** One note of the tune: scale step, and where in the bar it starts. */
export type TuneNote = [step: number, at: number]

interface Performance {
  fullness: number             // 0 sparse … 1 full
  decay: number                // under 1 rings longer
  brightness: number
  pace: number                 // over 1 is slower
  semitones: number            // key, from D
}
export interface Song extends Performance {
  kind: 'song'
  metre: Metre
  chords: Chord[]
  tune: TuneNote[][]
  barSeconds: number
  texture: Texture
  layers: Layer[]              // in the order they enter
}
export interface Bowls extends Performance {
  kind: 'bowls'
  order: number[]
  sixth: number                // tuning of the sixth, so its fifth stays pure
  group: number
  firstGap: number
}
export type Plan = Song | Bowls

export interface Strike { at: number; hz: number; gain: number; pan: number; seconds: number; decay: number; brightness: number }
export interface Score { strikes: Strike[]; seconds: number }

/** Scale steps in each chord. ii is left out: its fifth is sour in pure tuning. */
export const CHORDS: Record<Chord, number[]> = { I: [0, 2, 4], iii: [2, 4, 6], IV: [3, 5, 0], V: [4, 6, 1], vi: [5, 0, 2] }
/** Where each chord may lead; repeats are weights. */
const LEADS_TO: Record<Chord, Chord[]> = {
  I: ['vi', 'iii', 'IV', 'V', 'IV', 'vi'], iii: ['vi', 'IV'], vi: ['IV', 'iii', 'V', 'IV'], IV: ['I', 'V', 'V'], V: ['I', 'vi', 'vi'],
}
/** Rhythms for one bar: how many units it has, and which ones are struck. */
const RHYTHMS: Record<Metre, { units: number; cells: number[][] }> = {
  4: { units: 8, cells: [[0, 4], [0, 2, 4], [0, 4, 6], [0, 3, 4], [0, 2, 4, 6], [0, 6], [0, 3, 6], [0, 4, 5, 6], [0, 1, 2, 4]] },
  3: { units: 6, cells: [[0, 4], [0, 2, 4], [0, 2], [0, 3, 4], [0, 4, 5], [0, 2, 3, 4]] },
  6: { units: 6, cells: [[0, 3], [0, 2, 3], [0, 3, 5], [0, 2, 3, 5], [0, 1, 2, 3], [0, 3, 4, 5]] },
}
const METRES: Metre[] = [4, 3, 6]
const FORMS = ['abac', 'aabc', 'abbc', 'abca', 'aaac', 'abcb']
const TEXTURES = ['rise', 'fall', 'rock', 'offbeat', 'sparse', 'echo', 'hollow'] as const
/** A3 D4 E4 F#4 A4 B3 as steps; each set is consonant whatever order it is struck in. */
const BOWL_SETS = [
  { sixth: 27 / 16, notes: [-3, 0, 1, -2] },
  { sixth: 5 / 3, notes: [-3, 0, 1, 2] },
  { sixth: 5 / 3, notes: [0, 2, -3, -2] },
  { sixth: 27 / 16, notes: [1, -3, 0, 4] },
]
const HOME = [-7, -3, 0, 2, 4]
const LOWEST = -3, HIGHEST = 7           // the tune's range; octaves added over it stop at 10, as small speakers turn harsh
const BARS = 8, DRAFTS = 250

/** How full the piece is under each HA condition. Unknown ones sit in the middle. */
const FULLNESS: Record<string, number> = {
  sunny: 1, 'clear-night': 1, windy: 0.7, 'windy-variant': 0.6, partlycloudy: 0.65, cloudy: 0.35,
  rainy: 0.2, pouring: 0.1, 'lightning-rainy': 0.1, lightning: 0.2, hail: 0.1, 'snowy-rainy': 0.1, snowy: 0.1, fog: 0,
}

const mod = (n: number, m: number) => ((n % m) + m) % m
const inChord = (chord: Chord, step: number) => CHORDS[chord].includes(mod(step, 7))
const pick = <T>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng() * items.length)]
const shuffle = <T>(rng: Rng, items: readonly T[]): T[] => {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^ (h >>> 16)) >>> 0
}

/** mulberry32 */
export function random(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const EPOCH = Date.UTC(2026, 0, 1) / 86_400_000
const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000) - EPOCH

/** A choice of n that is never the same as the day before's, with nothing stored. */
function unlikeYesterday(day: number, what: string, n: number): number {
  let v = 0
  for (let i = 0; i <= day; i++) v = (v + 1 + (hash(`${what}/${i}`) % (n - 1))) % n
  return v
}

function writeChords(rng: Rng): Chord[] {
  for (;;) {
    const c: Chord[] = [pick(rng, ['I', 'I', 'I', 'vi'] as const)]
    while (c.length < BARS) c.push(pick(rng, LEADS_TO[c[c.length - 1]]))
    // Pauses away from home halfway, comes back by the front door, ends on it.
    const pauses = c[3] !== 'I' && c[3] !== 'iii' && c[4] !== c[3]
    const returns = (c[6] === 'V' || c[6] === 'IV') && c[7] === 'I'
    if (pauses && returns && new Set(c).size >= 3) return c
  }
}

function nearest(chord: Chord, step: number): number {
  let best = LOWEST, distance = Infinity
  for (let s = LOWEST; s <= HIGHEST; s++) {
    if (inChord(chord, s) && Math.abs(s - step) < distance) { best = s; distance = Math.abs(s - step) }
  }
  return best
}

function draftTune(rng: Rng, chords: Chord[], metre: Metre, centre: number): { cost: number; tune: TuneNote[][] } {
  const { units, cells } = RHYTHMS[metre]

  // Three two-bar ideas, each a rhythm and a shape.
  const ideas: Record<string, { cell: number[]; shape: number[] }[]> = {}
  for (const name of 'abc') {
    let at = 0
    ideas[name] = [0, 1].map(() => {
      const cell = pick(rng, cells)
      return { cell, shape: cell.map(() => (at = Math.max(-4, Math.min(5, at + pick(rng, [-1, 1, -1, 1, -2, 2, 3, -3, 0]))))) }
    })
  }

  const notes: { step: number; at: number; bar: number; main: boolean }[] = [];
  [...pick(rng, FORMS)].forEach((name, phrase) => {
    const from = centre + pick(rng, [0, 0, 1, 2, -1])
    let base: number | null = null
    ideas[name].forEach(({ cell, shape }, i) => cell.forEach((at, j) => {
      const bar = phrase * 2 + i
      const step: number = base === null ? (base = nearest(chords[bar], from)) : base + shape[j]
      notes.push({ step, at, bar, main: at === 0 || (cell[j + 1] ?? units) - at >= 3 })
    }))
  })

  // Main notes land on the chord. The rest may leave it only as steps between neighbours.
  for (const n of notes) if (n.main) n.step = nearest(chords[n.bar], n.step)
  notes.forEach((n, i) => {
    const alone = [notes[i - 1], notes[i + 1]].some(m => m && Math.abs(m.step - n.step) > 1)
    if (!n.main && alone && !inChord(chords[n.bar], n.step)) n.step = nearest(chords[n.bar], n.step)
  })

  const tune: TuneNote[][] = chords.map((_, bar) => notes.filter(n => n.bar === bar).map(n => [n.step, n.at]))
  tune[BARS - 1] = [[centre > 2 ? pick(rng, [0, 0, 0, 7]) : 0, 0]]

  const steps = tune.flat().map(([s]) => s)
  const leaps = steps.slice(1).map((s, i) => Math.abs(s - steps[i]))
  const low = Math.min(...steps), high = Math.max(...steps)
  let cost = 0
  for (const l of leaps) cost += Math.max(0, l - 2) ** 2 + (l === 0 ? 2 : 0)
  if (high - low < 4) cost += 9
  if (Math.max(...leaps) > 4 || low < LOWEST || high > HIGHEST) cost += 99
  if (leaps[leaps.length - 1] > 2) cost += 5
  return { cost, tune }
}

/** Any of the good drafts, not the best one: the best ones are all alike. */
function writeTune(rng: Rng, chords: Chord[], metre: Metre, centre: number): TuneNote[][] {
  const drafts = Array.from({ length: DRAFTS }, () => draftTune(rng, chords, metre, centre))
  const least = Math.min(...drafts.map(d => d.cost))
  return pick(rng, drafts.filter(d => d.cost <= Math.max(least + 5, 12))).tune
}

export function plan({ date, sky, temperature = 10 }: Day): Plan {
  const day = dayNumber(date)
  const rng = random(hash(`piece/${date}`))
  const weekday = mod(day + 4, 7)        // 0 = Sunday; the epoch was a Thursday
  const fullness = FULLNESS[sky ?? ''] ?? 0.5
  const how: Performance = {
    fullness,
    decay: 1.2 - 0.35 * (1 - fullness),
    brightness: Math.min(1.15, Math.max(0.65, 0.7 + (0.4 * (temperature + 2)) / 24 + (rng() - 0.5) * 0.2)),
    pace: weekday === 0 || weekday === 6 ? 1.1 : 1,
    semitones: unlikeYesterday(day, 'key', 6) - 3 + (temperature < 8 ? 0 : temperature < 17 ? 1 : 2),
  }

  if (unlikeYesterday(day, 'kind', 5) === 0) {
    const { sixth, notes } = pick(rng, BOWL_SETS)
    let order = shuffle(rng, notes)
    while (order[0] !== 0 && order[0] !== -3) order = shuffle(rng, notes)
    return { ...how, kind: 'bowls', sixth, order, group: pick(rng, [1, 2, 3]), firstGap: 3.4 + rng() }
  }

  const week = Math.floor((day + 3) / 7) // weeks start on Monday
  const metre = METRES[mod(day + (hash(`metre/${week}`) % 3), 3)]
  const chords = writeChords(rng)
  const tune = writeTune(rng, chords, metre, Math.floor(rng() * 5))
  // The tune is never last in, or it would arrive as a jump.
  const layers = pick<Layer[]>(rng, [['tune', 'bass', 'accompaniment'], ['tune', 'accompaniment', 'bass'], ['bass', 'tune', 'accompaniment']])
  return { ...how, kind: 'song', metre, chords, tune, layers, barSeconds: 2 + rng() * 1.1, texture: TEXTURES[unlikeYesterday(day, 'texture', 7)] }
}

const RATIOS = [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3, 15 / 8]
const D4 = 293.33

/**
 * The plan as strikes in time. `intro` brings the layers in one by one; without
 * it everything plays from the first bar, which is what repeats after it.
 */
export function perform(p: Plan, intro: boolean): Score {
  const strikes: Strike[] = []
  const jitter = random(1)
  const key = D4 * 2 ** (p.semitones / 12)
  const hz = (step: number) => {
    const degree = mod(step, 7)
    const ratio = degree === 5 && p.kind === 'bowls' ? p.sixth : RATIOS[degree]
    return key * ratio * 2 ** Math.floor(step / 7)
  }
  const strike = (step: number, at: number, gain: number, pan = 0, seconds = 4, decay = 1) => strikes.push({
    at: at + jitter() * 0.012, hz: hz(step), gain, pan, seconds: seconds / Math.sqrt(p.decay), decay: decay * p.decay, brightness: p.brightness,
  })

  if (p.kind === 'bowls') {
    const closest = (2.8 - 0.9 * p.fullness) * p.pace
    const answers = !intro ? 0 : p.fullness > 0.6 ? 2 : p.fullness > 0.3 ? 3 : 4
    let gap = intro ? p.firstGap * p.pace : closest
    let t = 0.2
    for (let i = 0; t < 38 * p.pace; i++) {
      const step = p.order[i % 4]
      strike(step, t, 1, [-0.35, 0.35, 0, 0.2][i % 4], 8, 0.55)
      for (let j = 1; j < p.group; j++) {
        if (!intro || i > j) strike(p.order[(i + j) % 4], t + j * 0.42, 0.5, j % 2 ? -0.3 : 0.3, 6, 0.7)
      }
      if (i >= answers && step <= 3) strike(step + 7, t + gap * 0.55, 0.3, -0.2, 5, 0.8)
      t += gap
      gap = Math.max(closest, gap * 0.82)
    }
    HOME.forEach((s, j) => strike(s, t + j * 0.32, 0.75, 0.15 * (j - 2), 8, 0.5))
    return { strikes, seconds: t + 9 }
  }

  const { units } = RHYTHMS[p.metre]
  const bar = p.barSeconds * p.pace
  const total = BARS * Math.max(2, Math.round(46 / (BARS * bar)))
  const enters = (layer: Layer) => (intro ? [0, 2, 4][p.layers.indexOf(layer)] : 0)
  const tuneIn = enters('tune'), bassIn = enters('bass'), restIn = enters('accompaniment')
  const damp = Math.max(0.85, 2.6 / p.barSeconds)
  const half = Math.floor(units / 2) / units

  for (let k = 0; k < total; k++) {
    const chord = p.chords[k % BARS], notes = p.tune[k % BARS]
    const start = 0.2 + k * bar
    if (k >= tuneIn) {
      const gain = tuneIn === 0 ? 0.9 : Math.min(0.9, 0.5 + 0.2 * (k - tuneIn))
      for (const [step, at] of notes) {
        strike(step, start + (at / units) * bar, gain, 0.1, 4, 0.95 * damp)
        if (k >= total - BARS && p.fullness > 0.3 && step <= 3) strike(step + 7, start + (at / units) * bar, 0.14, -0.3, 3, 1.4)
      }
    }
    if (k >= bassIn) strike(CHORDS[chord][0] - 7, start, 0.55, -0.1, 4.2, 0.8 * damp)
    if (k < restIn) continue

    const triad: number[] = []
    for (let s = -3; triad.length < 3; s++) if (inChord(chord, s)) triad.push(s)
    const add = (note: number, at: number, gain = 0.33) => strike(triad[note], start + at * bar, gain, 0.3 * (note - 1), 2.8, 1.25 * damp)
    switch (p.texture) {
      case 'rise': add(0, 2 / units); add(1, half); add(2, 1 - 2 / units); break
      case 'fall': add(2, 2 / units); add(1, half); add(0, 1 - 2 / units); break
      case 'rock':
        (units === 6 ? [0, 1, 2, 1, 0] : [0, 1, 2, 1, 2, 1, 0]).forEach((note, i) => { if (p.fullness > 0.25 || i % 2 === 0) add(note, (i + 1) / units) })
        break
      case 'offbeat': for (const at of units === 8 ? [0.25, 0.75] : [1 / 3, 2 / 3]) { add(0, at, 0.24); add(2, at, 0.24) } break
      case 'sparse': add(1, half, 0.38); break
      case 'hollow': add(0, 0, 0.3); add(2, half, 0.3); break
      case 'echo': strike(notes[0][0], start + half * bar, 0.26, -0.5, 3, 1.2 * damp); add(0, half, 0.25); break
    }
  }
  HOME.slice(0, 4).forEach((s, j) => strike(s, 0.2 + total * bar + j * 0.2, 0.5, 0, 6, 0.6))
  return { strikes, seconds: total * bar + 7 }
}

/** Pure: the time and the forecast → what the alarm's voice says. */
import { DAY_ENDS, ICY_BELOW, ICY_HUMIDITY, SAME_TEMPERATURE, WINDY_KMH } from '../../src/config/voice.ts'

/** One hour of the forecast. `condition` is Home Assistant's word for it. */
export interface Hour { at: Date; condition?: string; temperature?: number; humidity?: number; windKmh?: number }

const HOUR_MS = 60 * 60 * 1000
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty']

export function number(n: number): string {
  if (n < 0) return `minus ${number(-n)}`
  if (n < 20) return ONES[n]
  return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '')
}

const hourName = (h: number) => ONES[h % 12 || 12]

/** "half past seven", "twenty to eight", "seven oh three". */
export function clockTime(at: Date): string {
  const h = at.getHours(), m = at.getMinutes()
  if (m === 0) return h === 0 ? 'midnight' : h === 12 ? 'midday' : `${hourName(h)} o'clock`
  if (m % 5) return `${hourName(h)} ${m < 10 ? 'oh ' : ''}${number(m)}`
  const part = (n: number) => (n === 15 ? 'quarter' : n === 30 ? 'half' : number(n))
  return m <= 30 ? `${part(m)} past ${hourName(h)}` : `${part(60 - m)} to ${hourName(h + 1)}`
}

const roughly = (h: number) => (h % 24 === 12 ? 'midday' : h % 24 === 0 ? 'midnight' : `about ${hourName(h)}`)

/** Anything that falls from the sky, mildest first; a tie goes to the worse one. */
const WET = {
  rain: { all: 'rainy', comes: 'rain', once: 'a bit of rain', often: 'showers' },
  pour: { all: 'pouring', comes: 'heavy rain', once: 'a burst of heavy rain', often: 'heavy showers' },
  sleet: { all: 'sleety', comes: 'sleet', once: 'a bit of sleet', often: 'sleet showers' },
  snow: { all: 'snowy', comes: 'snow', once: 'a bit of snow', often: 'snow showers' },
  hail: { all: 'hail', comes: 'hail', once: 'some hail', often: 'hail showers' },
  storm: { all: 'stormy', comes: 'thunderstorms', once: 'a thunderstorm', often: 'thunderstorms' },
} as const
type Wet = keyof typeof WET

/** Dry skies, dullest first. */
const DRY = {
  fog: { all: 'foggy', comes: 'fog' },
  cloud: { all: 'cloudy', comes: 'cloud' },
  wind: { all: 'windy', comes: 'strong wind' },
  mixed: { all: 'a mix of sun and cloud', comes: 'some sun' },
  sun: { all: 'sunny', comes: 'sunshine' },
} as const
type Dry = keyof typeof DRY

type Sky = Wet | Dry | 'warning'

/** Every condition Home Assistant has. */
export const CONDITIONS: Record<string, Sky> = {
  'clear-night': 'sun', sunny: 'sun', partlycloudy: 'mixed', cloudy: 'cloud', fog: 'fog',
  rainy: 'rain', pouring: 'pour', snowy: 'snow', 'snowy-rainy': 'sleet', hail: 'hail',
  lightning: 'storm', 'lightning-rainy': 'storm', windy: 'wind', 'windy-variant': 'wind',
  exceptional: 'warning',
}

const isWet = (s: Sky): s is Wet => s in WET

/** The commonest; on a tie, the one later in `order`. */
function commonest<T extends string>(skies: Sky[], order: T[]): T {
  const count = (k: T) => skies.filter(s => s === k).length
  return order.reduce((best, k) => (count(k) >= count(best) ? k : best))
}

interface Known { hour: number; sky: Sky }

/** Runs of wet hours as [from, to) indexes; a single dry hour does not break one. */
function wetRuns(hours: Known[]): [number, number][] {
  const runs: [number, number][] = []
  hours.forEach(({ sky }, i) => {
    if (!isWet(sky)) return
    const last = runs.at(-1)
    if (last && i - last[1] <= 1) last[1] = i + 1
    else runs.push([i, i + 1])
  })
  return runs
}

function drySentence(hours: Known[], whole: string): string {
  const order = Object.keys(DRY) as Dry[]
  const bright = (s: Sky) => s === 'sun' || s === 'mixed'
  // Brightening up is worth hearing; clouding over is not.
  const turn = hours.findIndex(h => bright(h.sky))
  if (turn > 0 && hours.length - turn >= 3 && hours.slice(turn).every(h => bright(h.sky))) {
    const before = commonest(hours.slice(0, turn).map(h => h.sky), order)
    const after = commonest(hours.slice(turn).map(h => h.sky), order)
    return `It'll be ${DRY[before].all} ${early(hours[0].hour, hours[turn].hour)}, with ${DRY[after].comes} from ${roughly(hours[turn].hour)}.`
  }
  return `It'll be ${DRY[commonest(hours.map(h => h.sky), order)].all} ${whole}.`
}

/** What to call the stretch from the alarm until things change. */
function early(from: number, until: number): string {
  if (from >= 12) return 'at first'
  if (until <= 10) return 'first thing'
  return until <= 15 ? 'this morning' : 'most of the day'
}

/** One sentence for the day, naming one change at most. Null if there is nothing to go on. */
export function daySentence(hours: Known[]): string | null {
  if (hours.length === 0) return null
  if (hours.some(h => h.sky === 'warning')) return "There's a weather warning today."

  const from = hours[0].hour
  const whole = from < 12 ? 'all day' : from < 17 ? 'for the rest of the day' : 'this evening'
  const runs = wetRuns(hours)
  if (runs.length === 0) return drySentence(hours, whole)

  const skies = hours.map(h => h.sky)
  const kind = WET[skies.includes('storm') ? 'storm' : commonest(skies, Object.keys(WET) as Wet[])]
  const [start, end] = runs[0]
  const wetHours = runs.reduce((n, [a, b]) => n + b - a, 0)
  const falling = (when: string) => (kind === WET.hail ? `There'll be hail ${when}` : `It'll be ${kind.all} ${when}`)

  if (wetHours >= hours.length * 0.8) return kind === WET.hail ? "There'll be hail on and off." : `${falling(whole)}.`
  if (runs.length > 1) return `There'll be ${kind.often} on and off.`
  if (end - start === 1) return `It'll be mostly dry, with ${kind.once} around ${roughly(hours[start].hour).replace('about ', '')}.`
  if (start === 0) {
    const stops = hours[end].hour
    return from < 12 && stops <= 15
      ? `${falling(early(from, stops))}, but dry from ${roughly(stops)}.`
      : `${falling(`until ${roughly(stops)}`)}, then dry.`
  }
  const begins = hours[start].hour
  // When it stops is worth saying only if there is some day left after it.
  const when = hours.length - end >= 3
    ? `between ${roughly(begins)} and ${roughly(hours[end].hour).replace('about ', '')}`
    : `from ${roughly(begins)}`
  return `It'll be dry ${early(from, begins)}, with ${kind.comes} ${when}.`
}

export function temperatureSentence(now: number | undefined, ahead: number[]): string | null {
  if (now === undefined) return null
  const t = Math.round(now)
  const degrees = `${number(t)} ${Math.abs(t) === 1 ? 'degree' : 'degrees'}`
  if (ahead.length === 0) return `It's ${degrees}.`
  const high = Math.round(Math.max(...ahead)), low = Math.round(Math.min(...ahead))
  if (high - t > SAME_TEMPERATURE) return `It's ${degrees} now, and it'll get up to ${number(high)}.`
  if (t - low > SAME_TEMPERATURE) return `It's ${degrees} now, and it'll get colder.`
  return `It's ${degrees}, and it'll stay about there.`
}

export interface Morning { at: Date; temperature?: number; hours?: Hour[] }

/** What she says when the alarm first rings. Whatever is not known is left out. */
export function morningLine({ at, temperature, hours = [] }: Morning): string {
  const first = new Date(at).setMinutes(0, 0, 0)
  const last = Math.max(new Date(at).setHours(DAY_ENDS, 0, 0, 0), first + 3 * HOUR_MS)
  const ahead = hours.filter(h => h.at.getTime() >= first && h.at.getTime() < last)
  const known = ahead.flatMap(h => {
    const sky = h.condition === undefined ? undefined : CONDITIONS[h.condition]
    return sky ? [{ hour: h.at.getHours(), sky }] : []
  })
  const early = ahead.filter(h => h.at.getTime() < first + 3 * HOUR_MS)
  const icy = early.some(h => h.temperature !== undefined && h.temperature <= ICY_BELOW
    && ((h.humidity ?? 0) >= ICY_HUMIDITY || isWet(CONDITIONS[h.condition ?? ''] ?? 'cloud')))
  const day = daySentence(known)
  const windy = ahead.some(h => (h.windKmh ?? 0) >= WINDY_KMH) && !day?.includes('wind')

  return [
    `It's ${clockTime(at)} on ${DAYS[at.getDay()]}.`,
    day,
    windy && "And it'll be windy.",
    icy && 'It might be icy first thing.',
    temperatureSentence(temperature, ahead.flatMap(h => h.temperature ?? [])),
  ].filter(Boolean).join(' ')
}

/** After a snooze she has said the rest already. */
export const snoozeLine = (at: Date) => `It's ${clockTime(at)} now.`

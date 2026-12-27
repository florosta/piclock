import { SUN_ENTITY, TEMPERATURE_ENTITY, WEATHER_ENTITY, WEATHER_TIMEOUT_MS } from '../../src/config/alarmSound.ts'
import { twoDigits } from '../../src/lib/alarms.ts'
import { askHA, type HA } from '../ha.ts'
import type { Day } from './compose.ts'

interface State { state?: string; attributes?: Record<string, unknown> }

/** The local calendar date: what the piece is written from. */
export function localDate(at: Date): string {
  return `${at.getFullYear()}-${twoDigits(at.getMonth() + 1)}-${twoDigits(at.getDate())}`
}

/** What the piece needs to know about the morning. Anything HA cannot say is left out. */
export async function readDay(at: Date, ha: HA, request: typeof fetch = fetch): Promise<Day> {
  const day: Day = { date: localDate(at) }
  if (!ha.url || !ha.token) return day
  const read = async (id: string): Promise<State | null> => {
    try {
      const r = await askHA(ha, `states/${id}`, { signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS), request })
      return r.ok ? await r.json() as State : null
    } catch {
      return null
    }
  }
  const [weather, outside, sun] = await Promise.all([WEATHER_ENTITY, TEMPERATURE_ENTITY, SUN_ENTITY].map(read))

  if (weather?.state) day.sky = weather.state
  // An unavailable sensor reads "unavailable", and an empty one would read as 0°.
  const reading = [outside?.state, weather?.attributes?.temperature]
    .filter(v => v !== undefined && v !== null && v !== '').map(Number).find(Number.isFinite)
  if (reading !== undefined) day.temperature = reading
  const rises = Date.parse(String(sun?.attributes?.next_rising))
  if (sun?.state && Number.isFinite(rises)) day.dark = sun.state === 'below_horizon' && rises > at.getTime()
  return day
}

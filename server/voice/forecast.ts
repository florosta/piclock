import { WEATHER_ENTITY, WEATHER_TIMEOUT_MS } from '../../src/config/alarmSound.ts'
import type { HA } from '../alarm/day.ts'
import type { Hour } from './words.ts'

// Only the way to the readings: what is found there is checked before it is used.
interface Forecasts { service_response?: Record<string, { forecast?: unknown } | undefined> }
interface Weather { attributes?: { wind_speed_unit?: string } }

const KMH: Record<string, number> = { 'km/h': 1, mph: 1.609, 'm/s': 3.6, kn: 1.852, 'ft/s': 1.097 }
const finite = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/** The hours ahead, from Home Assistant. Empty if it cannot say: she then leaves the weather out. */
export async function readForecast({ url, token }: HA, request: typeof fetch = fetch): Promise<Hour[]> {
  if (!url || !token) return []
  const ask = async <T>(path: string, body?: unknown): Promise<T | null> => {
    const r = await request(`${url}/api/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
    })
    if (!r.ok) throw new Error(`Home Assistant said ${r.status}`)
    return await r.json() as T | null
  }
  try {
    const [answer, state] = await Promise.all([
      ask<Forecasts>('services/weather/get_forecasts?return_response', { entity_id: WEATHER_ENTITY, type: 'hourly' }),
      // Only for the wind's unit, so not worth losing the forecast over.
      ask<Weather>(`states/${WEATHER_ENTITY}`).catch(() => null),
    ])
    const hours = answer?.service_response?.[WEATHER_ENTITY]?.forecast
    if (!Array.isArray(hours)) return []
    const kmh = KMH[state?.attributes?.wind_speed_unit ?? ''] ?? 1
    return hours.flatMap((h): Hour[] => {
      const at = new Date(h?.datetime)
      if (Number.isNaN(at.getTime())) return []
      const wind = finite(h.wind_speed)
      return [{
        at,
        condition: typeof h.condition === 'string' ? h.condition : undefined,
        temperature: finite(h.temperature),
        humidity: finite(h.humidity),
        windKmh: wind === undefined ? undefined : wind * kmh,
      }]
    })
  } catch (e) {
    console.error('no forecast for the voice:', e instanceof Error ? e.message : e)
    return []
  }
}

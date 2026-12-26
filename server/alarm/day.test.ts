import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localDate, readDay } from './day.ts'

const at = new Date(2027, 0, 4, 7, 30)
const ha = { url: 'http://ha.test', token: 't' }
const house = (states: Record<string, unknown>) => (async (url: string) => {
  const id = String(url).split('/').pop()!
  return id in states ? Response.json(states[id]) : new Response('{}', { status: 404 })
}) as unknown as typeof fetch
const sun = (state: string, rises: Date) => ({ state, attributes: { next_rising: rises.toISOString() } })

test('localDate: the date on the wall, not in UTC', () => {
  assert.equal(localDate(new Date(2027, 0, 4, 0, 5)), '2027-01-04')
  assert.equal(localDate(new Date(2027, 0, 4, 23, 55)), '2027-01-04')
})

test('readDay: weather, temperature, and dark until sunrise', async () => {
  const read = (rises: Date) => readDay(at, ha, house({
    'weather.forecast_home': { state: 'rainy', attributes: { temperature: 9 } },
    'sensor.home_outdoor_temperature': { state: '7.5' },
    'sun.sun': sun('below_horizon', rises),
  }))
  assert.deepEqual(await read(new Date(2027, 0, 4, 8, 5)), { date: '2027-01-04', sky: 'rainy', temperature: 7.5, dark: true })
  assert.equal((await read(new Date(2027, 0, 4, 7, 25))).dark, false)
})

test('readDay: a dead sensor falls back to the forecast', async () => {
  const day = await readDay(at, ha, house({
    'weather.forecast_home': { state: 'sunny', attributes: { temperature: 21 } },
    'sensor.home_outdoor_temperature': { state: 'unavailable' },
  }))
  assert.equal(day.temperature, 21)
})

test('readDay: HA down or not configured leaves the date', async () => {
  const down = (async () => { throw new Error('down') }) as unknown as typeof fetch
  assert.deepEqual(await readDay(at, ha, down), { date: '2027-01-04' })
  assert.deepEqual(await readDay(at, {}), { date: '2027-01-04' })
})

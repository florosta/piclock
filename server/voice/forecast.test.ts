import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readForecast } from './forecast.ts'

const ha = { url: 'http://ha.test', token: 't' }
const answer = (forecast: unknown) => ({ service_response: { 'weather.forecast_home': { forecast } } })
const house = (forecast: unknown, unit?: string) => (async (url: string) =>
  String(url).includes('get_forecasts') ? Response.json(answer(forecast))
    : unit ? Response.json({ attributes: { wind_speed_unit: unit } }) : new Response('{}', { status: 500 })
) as unknown as typeof fetch

test('readForecast: hours, with the wind in km/h', async () => {
  const one = { datetime: '2027-01-05T07:00:00+00:00', condition: 'rainy', temperature: 4.1, humidity: 80, wind_speed: 10 }
  const expected = { at: new Date('2027-01-05T07:00:00Z'), condition: 'rainy', temperature: 4.1, humidity: 80 }
  assert.deepEqual(await readForecast(ha, house([one], 'm/s')), [{ ...expected, windKmh: 36 }])
  assert.deepEqual(await readForecast(ha, house([one])), [{ ...expected, windKmh: 10 }])
})

test('readForecast: nonsense, HA down or not configured is no forecast', async t => {
  t.mock.method(console, 'error', () => {})
  const down = (async () => { throw new Error('down') }) as unknown as typeof fetch
  assert.deepEqual(await readForecast(ha, house([{ datetime: 'soon' }, null])), [])
  assert.deepEqual(await readForecast(ha, house(null)), [])
  assert.deepEqual(await readForecast(ha, down), [])
  assert.deepEqual(await readForecast({}, down), [])
})

test('readForecast: an answer that is not JSON is not quoted in the log', async t => {
  const log = t.mock.method(console, 'error', () => {})
  const broken = (async () => new Response('private words')) as unknown as typeof fetch
  assert.deepEqual(await readForecast(ha, broken), [])
  assert.doesNotMatch(String(log.mock.calls[0].arguments), /private/)
})

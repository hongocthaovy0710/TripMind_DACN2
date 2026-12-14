import assert from 'node:assert/strict'
import test from 'node:test'
import { loadWeatherForecast, WeatherRequestError } from './weatherApi.ts'
import { buildTravelWeatherAdvice, resolveWeatherTheme, resolveWeatherVisualState } from './weatherVisual.ts'

const location = { name: 'Hà Nội', region: 'Việt Nam', latitude: 21.0285, longitude: 105.8542 }
function forecastPayload() {
  return {
    timezone: 'Asia/Ho_Chi_Minh',
    current: { time: '2026-12-13T20:00', temperature_2m: 23, apparent_temperature: 25, relative_humidity_2m: 76,
      precipitation: 0, weather_code: 3, wind_speed_10m: 8, is_day: 0, cloud_cover: 90, pressure_msl: 1012 },
    hourly: { time: ['2026-12-13T20:00', '2026-12-13T21:00'], temperature_2m: [23, 22], weather_code: [3, 2] },
    daily: { time: ['2026-12-13'], weather_code: [3], temperature_2m_max: [25], temperature_2m_min: [20] },
  }
}
function okResponse(data = forecastPayload()) { return new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } }) }

test('maps the requested observed weather conditions to visual states', () => {
  const fixtures = [
    [0, true, undefined, 'clear-day'], [0, false, undefined, 'clear-night'], [1, true, undefined, 'partly-cloudy-day'],
    [2, false, undefined, 'partly-cloudy-night'], [3, true, 40, 'cloudy'], [3, false, 95, 'overcast'],
    [51, true, undefined, 'drizzle'], [65, true, undefined, 'heavy-rain'], [71, true, undefined, 'snow'],
    [86, false, undefined, 'heavy-snow'], [45, true, undefined, 'fog'], [95, false, undefined, 'thunderstorm'],
    [66, false, undefined, 'sleet'], [999, true, undefined, 'unknown'],
  ]
  for (const [code, isDay, clouds, expected] of fixtures) {
    assert.equal(resolveWeatherVisualState(code, isDay, clouds), expected, `condition ${code}, day=${isDay}`)
  }
})

test('produces readable themes for daytime snow and nighttime rain', () => {
  assert.equal(resolveWeatherTheme('snow', true).tone, 'light')
  assert.equal(resolveWeatherTheme('rain', false).tone, 'dark')
})

test('travel advice is based on mapped conditions and observed temperature', () => {
  assert.ok(buildTravelWeatherAdvice('rain', 9).some(value => value.includes('ô')))
  assert.ok(buildTravelWeatherAdvice('clear-day', 33).some(value => value.includes('nước')))
  assert.deepEqual(buildTravelWeatherAdvice('unknown', 20), [])
})

test('retries one request timeout, then returns the real response', async () => {
  let calls = 0
  const fetcher = (_url, init) => {
    calls += 1
    if (calls === 1) return new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })
    })
    return Promise.resolve(okResponse())
  }
  const response = await loadWeatherForecast(location, new AbortController().signal, fetcher, 10)
  assert.equal(calls, 2)
  assert.equal(response.current.temperature_2m, 23)
})

test('does not retry authentication or client errors', async () => {
  let calls = 0
  const fetcher = async () => { calls += 1; return new Response('', { status: 401 }) }
  await assert.rejects(loadWeatherForecast(location, new AbortController().signal, fetcher, 100), error => {
    assert.ok(error instanceof WeatherRequestError)
    assert.equal(error.status, 401)
    return true
  })
  assert.equal(calls, 1)
})

test('rejects incomplete provider data without retrying or inventing weather', async () => {
  let calls = 0
  const fetcher = async () => { calls += 1; return okResponse({}) }
  await assert.rejects(loadWeatherForecast(location, new AbortController().signal, fetcher, 100), /dữ liệu chưa đầy đủ/i)
  assert.equal(calls, 1)
})

test('an aborted older city request cannot be treated as current data', async () => {
  const older = new AbortController()
  let started = false
  const fetcher = (url, init) => {
    if (String(url).includes('latitude=40')) {
      started = true
      return new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }))
    }
    return Promise.resolve(okResponse())
  }
  const oldRequest = loadWeatherForecast({ ...location, latitude: 40 }, older.signal, fetcher, 1000)
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(started, true)
  older.abort()
  await assert.rejects(oldRequest)
  const latest = await loadWeatherForecast({ ...location, latitude: 35 }, new AbortController().signal, fetcher, 1000)
  assert.equal(latest.current.temperature_2m, 23)
})

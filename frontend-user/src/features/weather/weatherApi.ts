export type WeatherLocation = {
  name: string
  region: string
  latitude: number
  longitude: number
}

export type WeatherCurrent = {
  time: string
  temperature_2m: number
  apparent_temperature: number
  relative_humidity_2m: number
  precipitation: number
  weather_code: number
  wind_speed_10m: number
  is_day: number
  wind_direction_10m?: number
  wind_gusts_10m?: number
  cloud_cover?: number
  pressure_msl?: number
}

export type WeatherHourly = {
  time: string[]
  temperature_2m: number[]
  precipitation_probability?: number[]
  weather_code: number[]
  is_day?: number[]
  uv_index?: number[]
  visibility?: number[]
  wind_speed_10m?: number[]
}

export type WeatherDaily = {
  time: string[]
  weather_code: number[]
  temperature_2m_max: number[]
  temperature_2m_min: number[]
  precipitation_probability_max?: number[]
  sunrise?: string[]
  sunset?: string[]
  uv_index_max?: number[]
}

export type WeatherForecast = {
  timezone: string
  current: WeatherCurrent
  hourly: WeatherHourly
  daily: WeatherDaily
}

export type WeatherSnapshot = {
  location: WeatherLocation
  forecast: WeatherForecast
  fetchedAt: number
  stale: boolean
}

export class WeatherRequestError extends Error {
  readonly status?: number
  readonly kind: 'network' | 'timeout' | 'http' | 'data'
  constructor(message: string, status?: number, kind: 'network' | 'timeout' | 'http' | 'data' = 'network') {
    super(message)
    this.name = 'WeatherRequestError'
    this.status = status
    this.kind = kind
  }
}

const requestTimeoutMs = 8_000
const retryDelayMs = 350
const retryableStatuses = new Set([500, 502, 503, 504])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
function isNumber(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) }
function isNumberArray(value: unknown): value is number[] { return Array.isArray(value) && value.every(isNumber) }
function isStringArray(value: unknown): value is string[] { return Array.isArray(value) && value.every(item => typeof item === 'string') }

function parseForecast(value: unknown): WeatherForecast {
  if (!isRecord(value) || !isRecord(value.current) || !isRecord(value.hourly) || !isRecord(value.daily)
    || typeof value.timezone !== 'string') {
    throw new WeatherRequestError('Nguồn thời tiết trả về dữ liệu chưa đầy đủ.', undefined, 'data')
  }
  const current = value.current
  const hourly = value.hourly
  const daily = value.daily
  if (typeof current.time !== 'string' || !isNumber(current.temperature_2m) || !isNumber(current.apparent_temperature)
    || !isNumber(current.relative_humidity_2m) || !isNumber(current.precipitation) || !isNumber(current.weather_code)
    || !isNumber(current.wind_speed_10m) || !isNumber(current.is_day)
    || !isStringArray(hourly.time) || hourly.time.length === 0 || !isNumberArray(hourly.temperature_2m)
    || !isNumberArray(hourly.weather_code) || hourly.temperature_2m.length !== hourly.time.length
    || hourly.weather_code.length !== hourly.time.length || !isStringArray(daily.time) || daily.time.length === 0
    || !isNumberArray(daily.weather_code) || !isNumberArray(daily.temperature_2m_max) || !isNumberArray(daily.temperature_2m_min)
    || daily.weather_code.length !== daily.time.length || daily.temperature_2m_max.length !== daily.time.length
    || daily.temperature_2m_min.length !== daily.time.length) {
    throw new WeatherRequestError('Nguồn thời tiết trả về dữ liệu chưa đầy đủ.', undefined, 'data')
  }
  return value as unknown as WeatherForecast
}

function makeUrl(location: WeatherLocation): string {
  const params = new URLSearchParams({
    latitude: String(location.latitude), longitude: String(location.longitude), timezone: 'auto', forecast_days: '7',
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,is_day,wind_direction_10m,wind_gusts_10m,cloud_cover,pressure_msl',
    hourly: 'temperature_2m,precipitation_probability,weather_code,is_day,uv_index,visibility,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max',
  })
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`
}

function waitForRetry(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new Error('Request aborted')); return }
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve() }, ms)
    const abort = () => { clearTimeout(timer); signal.removeEventListener('abort', abort); reject(new Error('Request aborted')) }
    signal.addEventListener('abort', abort, { once: true })
  })
}

export async function loadWeatherForecast(
  location: WeatherLocation,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
  timeoutMs = requestTimeoutMs,
): Promise<WeatherForecast> {
  if (!Number.isFinite(location.latitude) || Math.abs(location.latitude) > 90
    || !Number.isFinite(location.longitude) || Math.abs(location.longitude) > 180) {
    throw new WeatherRequestError('Địa điểm không có tọa độ hợp lệ.', undefined, 'data')
  }
  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal.aborted) throw new Error('Request aborted')
    const request = new AbortController()
    let timedOut = false
    const forwardAbort = () => request.abort()
    signal.addEventListener('abort', forwardAbort, { once: true })
    const timeout = setTimeout(() => { timedOut = true; request.abort() }, timeoutMs)
    try {
      const response = await fetcher(makeUrl(location), { signal: request.signal, headers: { Accept: 'application/json' } })
      if (!response.ok) {
        const transient = retryableStatuses.has(response.status)
        const message = response.status === 429
          ? 'Open‑Meteo đang giới hạn yêu cầu. Vui lòng đợi một chút rồi thử lại.'
          : `Nguồn thời tiết trả về lỗi HTTP ${response.status}.`
        throw new WeatherRequestError(message, response.status, transient ? 'network' : 'http')
      }
      let payload: unknown
      try { payload = await response.json() } catch {
        throw new WeatherRequestError('Không đọc được dữ liệu JSON từ nguồn thời tiết.', undefined, 'data')
      }
      return parseForecast(payload)
    } catch (error) {
      if (signal.aborted) throw error
      lastError = timedOut
        ? new WeatherRequestError('Nguồn thời tiết phản hồi quá chậm.', undefined, 'timeout')
        : error instanceof WeatherRequestError ? error
          : new WeatherRequestError('Không kết nối được tới nguồn thời tiết.', undefined, 'network')
      const shouldRetry = attempt === 0 && (timedOut
        || (lastError instanceof WeatherRequestError && lastError.kind === 'network'))
      if (!shouldRetry) break
    } finally {
      clearTimeout(timeout)
      signal.removeEventListener('abort', forwardAbort)
    }
    await waitForRetry(retryDelayMs, signal)
  }
  if (lastError instanceof WeatherRequestError && lastError.kind === 'timeout') {
    throw new WeatherRequestError('Nguồn thời tiết không phản hồi sau hai lần thử. Kiểm tra kết nối rồi thử lại.', undefined, 'timeout')
  }
  throw lastError instanceof Error ? lastError : new WeatherRequestError('Không tải được dự báo thời tiết.')
}

const forecastCache = new Map<string, Omit<WeatherSnapshot, 'location' | 'stale'>>()
export function weatherLocationKey(location: WeatherLocation): string {
  return `${location.latitude.toFixed(3)},${location.longitude.toFixed(3)}`
}
export function getWeatherCache(location: WeatherLocation): Omit<WeatherSnapshot, 'location' | 'stale'> | undefined {
  const key = weatherLocationKey(location)
  const cached = forecastCache.get(key)
  if (cached) { forecastCache.delete(key); forecastCache.set(key, cached) }
  return cached
}
export function setWeatherCache(location: WeatherLocation, forecast: WeatherForecast, fetchedAt: number): void {
  const key = weatherLocationKey(location)
  forecastCache.delete(key)
  forecastCache.set(key, { forecast, fetchedAt })
  while (forecastCache.size > 12) forecastCache.delete(forecastCache.keys().next().value as string)
}

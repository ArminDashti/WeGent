import { Hono } from 'hono'
import { cors } from 'hono/cors'

type Env = {
  DATA: KVNamespace
  CORS_ORIGINS?: string
  ACCOUNTING_ADMIN_TOKEN?: string
}

type Account = {
  id: number
  email?: string | null
  password_hash?: string | null
  display_name?: string
  first_name?: string
  last_name?: string
  is_admin?: number | boolean
  kind?: string
  created_at: string
  last_seen_at: string
  [k: string]: unknown
}

type City = { id: number; slug: string; name_en: string; lat: number; lon: number; important: number }
type CurrentRow = Record<string, unknown> & { city_id: number }
type DailyRow = Record<string, unknown> & { city_id: number; date: string }
type ExtraRow = Record<string, unknown> & { city_id: number }
type UsageEvent = { id: number; user_id: number; endpoint: string; method: string; status_code: number; cost_units: number; ip_address?: string | null; created_at: string }
type SessionRow = { token_hash: string; user_id: number; created_at: string; expires_at: string; last_seen_at: string }

type State = {
  cities: City[]
  current_weather: CurrentRow[]
  daily_forecast: DailyRow[]
  city_extras: ExtraRow[]
  sync_meta: { key: string; value: string }[]
  users: Account[]
  sessions: SessionRow[]
  usage_events: UsageEvent[]
  api_keys: Record<string, unknown>[]
  nextUserId: number
  nextUsageId: number
  nextApiKeyId: number
}

type Vars = { account?: Account; accountToken?: string; isNewAccount?: boolean }

const STATE_KEY = 'state'
const COOKIE_NAME = 'wegent_account'
const API_KEY_PREFIX = 'wegent_'
const PBKDF2_ITERATIONS = 210000

const CODES: Record<number, string> = {
  0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Depositing rime fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Dense drizzle', 56: 'Light freezing drizzle', 57: 'Dense freezing drizzle',
  61: 'Slight rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Light freezing rain', 67: 'Heavy freezing rain',
  71: 'Slight snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Slight showers', 81: 'Showers',
  82: 'Violent showers', 85: 'Slight snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm',
  96: 'Thunderstorm with hail', 99: 'Thunderstorm with heavy hail',
}
const GROUP_BY_CODE: Record<number, string> = {
  0: 'clear', 1: 'clear', 2: 'cloudy', 3: 'cloudy', 45: 'fog', 48: 'fog', 51: 'drizzle', 53: 'drizzle', 55: 'drizzle',
  56: 'drizzle', 57: 'drizzle', 61: 'rain', 63: 'rain', 65: 'rain', 66: 'rain', 67: 'rain', 71: 'snow', 73: 'snow',
  75: 'snow', 77: 'snow', 80: 'rain', 81: 'rain', 82: 'rain', 85: 'snow', 86: 'snow', 95: 'storm', 96: 'storm', 99: 'storm',
}
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

function label(code: unknown): string {
  if (code === null || code === undefined) return '—'
  return CODES[Number(code)] ?? 'Unknown'
}

function groupFromCode(code: unknown): string | null {
  if (code === null || code === undefined) return null
  return GROUP_BY_CODE[Number(code)] ?? null
}

function nowIso(): string {
  return new Date().toISOString()
}

function tehranNow(): Date {
  return new Date(Date.now() + 3.5 * 3600 * 1000)
}

function tehranToday(): string {
  return tehranNow().toISOString().slice(0, 10)
}

function tehranHm(): string {
  return tehranNow().toISOString().slice(11, 16)
}

function compass(deg: unknown): string | null {
  if (deg === null || deg === undefined) return null
  return COMPASS[Math.round(Number(deg) / 22.5) % 16]
}

function uvLabel(uv: unknown): string | null {
  if (uv === null || uv === undefined) return null
  const n = Number(uv)
  if (n < 3) return 'Low'
  if (n < 6) return 'Moderate'
  if (n < 8) return 'High'
  if (n < 11) return 'Very high'
  return 'Extreme'
}

function aqiCategory(aqi: unknown): string | null {
  if (aqi === null || aqi === undefined) return null
  const n = Number(aqi)
  if (n <= 20) return 'Good'
  if (n <= 40) return 'Fair'
  if (n <= 60) return 'Moderate'
  if (n <= 80) return 'Poor'
  if (n <= 100) return 'Very poor'
  return 'Extremely poor'
}

function emptyState(): State {
  return {
    cities: [], current_weather: [], daily_forecast: [], city_extras: [], sync_meta: [],
    users: [], sessions: [], usage_events: [], api_keys: [],
    nextUserId: 1, nextUsageId: 1, nextApiKeyId: 1,
  }
}

let writeQueue: Promise<unknown> = Promise.resolve()

async function loadState(env: Env): Promise<State> {
  const raw = await env.DATA.get(STATE_KEY)
  if (!raw) return emptyState()
  const s = JSON.parse(raw) as State
  const base = emptyState()
  for (const k of Object.keys(base) as (keyof State)[]) {
    if (Array.isArray(base[k])) {
      if (!Array.isArray(s[k])) (s as Record<string, unknown>)[k] = []
    }
  }
  s.nextUserId = s.nextUserId || Math.max(0, ...s.users.map((u) => Number(u.id) || 0)) + 1
  s.nextUsageId = s.nextUsageId || Math.max(0, ...s.usage_events.map((e) => Number(e.id) || 0)) + 1
  s.nextApiKeyId = s.nextApiKeyId || Math.max(0, ...s.api_keys.map((k) => Number(k.id) || 0)) + 1
  return s
}

function mutateState<T>(env: Env, fn: (state: State) => T | Promise<T>): Promise<T> {
  const run = writeQueue.then(async () => {
    const state = await loadState(env)
    const result = await fn(state)
    await env.DATA.put(STATE_KEY, JSON.stringify(state))
    return result
  })
  writeQueue = run.catch(() => undefined)
  return run
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

function b64url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function randomToken(bytes = 32): string {
  const arr = new Uint8Array(bytes)
  crypto.getRandomValues(arr)
  return b64url(arr)
}

async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16)
  crypto.getRandomValues(salt)
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS }, key, 256)
  const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${hex(salt)}$${hex(new Uint8Array(bits))}`
}

async function verifyPassword(password: string, stored?: string | null): Promise<boolean> {
  if (!stored) return false
  const parts = stored.split('$')
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false
  const iterations = Number(parts[1])
  const salt = new Uint8Array(parts[2].match(/.{2}/g)!.map((h) => parseInt(h, 16)))
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  const hex = Array.from(new Uint8Array(bits), (x) => x.toString(16).padStart(2, '0')).join('')
  return hex === parts[3]
}

function publicAccount(user: Account) {
  let displayName = String(user.display_name || '')
  const first = String(user.first_name || '')
  const last = String(user.last_name || '')
  if (!displayName && (first || last)) displayName = `${first} ${last}`.trim()
  return {
    id: user.id,
    kind: user.kind ?? 'guest',
    email: user.email ?? null,
    display_name: displayName,
    first_name: first,
    last_name: last,
    is_admin: Boolean(user.is_admin),
    created_at: user.created_at,
    last_seen_at: user.last_seen_at,
  }
}

function publicApiKey(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name || '',
    key_prefix: row.key_prefix,
    created_at: row.created_at,
    last_used_at: row.last_used_at ?? null,
    revoked_at: row.revoked_at ?? null,
  }
}

function cookieToken(request: Request): string | null {
  const cookie = request.headers.get('cookie') || ''
  for (const part of cookie.split(';')) {
    const idx = part.indexOf('=')
    if (idx < 0) continue
    if (part.slice(0, idx).trim() === COOKIE_NAME) return decodeURIComponent(part.slice(idx + 1).trim())
  }
  return null
}

function extractToken(request: Request): string | null {
  const auth = request.headers.get('authorization') || ''
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim() || null
  return request.headers.get('x-api-key') || request.headers.get('x-account-token') || cookieToken(request)
}

function createSession(state: State, userId: number): { token: string; row: SessionRow } {
  const token = randomToken(32)
  const now = nowIso()
  const row: SessionRow = {
    token_hash: '', // filled by async caller
    user_id: userId,
    created_at: now,
    expires_at: new Date(Date.now() + 90 * 86400 * 1000).toISOString(),
    last_seen_at: now,
  }
  void state
  return { token, row }
}

async function resolvePresentedToken(state: State, token: string | null, update = false): Promise<Account | null> {
  if (!token) return null
  const hash = await sha256Hex(token)
  const now = nowIso()
  let user: Account | undefined
  const session = state.sessions.find((s) => s.token_hash === hash && s.expires_at > now)
  if (session) {
    user = state.users.find((u) => Number(u.id) === Number(session.user_id))
    if (user && update) {
      session.last_seen_at = now
      user.last_seen_at = now
    }
  } else if (token.startsWith(API_KEY_PREFIX) || token.startsWith('wa_')) {
    const row = state.api_keys.find((k) => k.key_hash === hash && !k.revoked_at)
    if (row) {
      user = state.users.find((u) => Number(u.id) === Number(row.user_id))
      if (user && update) {
        row.last_used_at = now
        user.last_seen_at = now
      }
    }
  }
  return user ?? null
}

function endpointLabel(path: string): string {
  if (path.startsWith('/api/cities/')) return '/api/cities/{slug}'
  return path
}

function costFor(_method: string, path: string): number {
  if (path === '/api/sync') return 10
  if (path === '/api/location' || path === '/api/weather' || path === '/api/location/search') return 5
  if (path.startsWith('/api/cities/')) return 3
  return 1
}

function usageSummary(state: State, userId: number, includeRecent = true) {
  const now = new Date()
  const today = now.toISOString().slice(0, 10)
  const last7 = new Date(now.getTime() - 7 * 86400000).toISOString()
  const events = state.usage_events.filter((e) => Number(e.user_id) === Number(userId))
  const sumUnits = (list: UsageEvent[]) => list.reduce((a, e) => a + Number(e.cost_units || 0), 0)
  const todayEvents = events.filter((e) => String(e.created_at).slice(0, 10) === today)
  const last7Events = events.filter((e) => e.created_at >= last7)
  const byEndpoint = new Map<string, { endpoint: string; requests: number; units: number }>()
  for (const e of events) {
    const cur = byEndpoint.get(e.endpoint) ?? { endpoint: e.endpoint, requests: 0, units: 0 }
    cur.requests++
    cur.units += Number(e.cost_units || 0)
    byEndpoint.set(e.endpoint, cur)
  }
  const by_endpoint = [...byEndpoint.values()].sort((a, b) => b.units - a.units || a.endpoint.localeCompare(b.endpoint))
  const recent = includeRecent
    ? events.slice().sort((a, b) => Number(b.id) - Number(a.id)).slice(0, 20).map((e) => ({ endpoint: e.endpoint, method: e.method, status_code: e.status_code, cost_units: e.cost_units, created_at: e.created_at }))
    : []
  return {
    total_requests: events.length,
    total_units: sumUnits(events),
    today_requests: todayEvents.length,
    today_units: sumUnits(todayEvents),
    last_7d_requests: last7Events.length,
    last_7d_units: sumUnits(last7Events),
    by_endpoint,
    recent,
  }
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371
  const p1 = (lat1 * Math.PI) / 180
  const p2 = (lat2 * Math.PI) / 180
  const dphi = ((lat2 - lat1) * Math.PI) / 180
  const dlambda = ((lon2 - lon1) * Math.PI) / 180
  const a = Math.sin(dphi / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dlambda / 2) ** 2
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(a)))
}

function nearestCity(state: State, lat: number, lon: number) {
  let best: { slug: string; name_en: string; distance_km: number } | null = null
  for (const c of state.cities) {
    const dist = haversineKm(lat, lon, Number(c.lat), Number(c.lon))
    if (!best || dist < best.distance_km) best = { slug: c.slug, name_en: c.name_en, distance_km: Math.round(dist * 10) / 10 }
  }
  return best
}

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'
const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search'

function at<T>(values: T[] | undefined | null, i: number): T | undefined {
  return Array.isArray(values) && i < values.length ? values[i] : undefined
}

async function fetchPoint(lat: number, lon: number) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl',
    hourly: 'visibility,uv_index',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset,uv_index_max',
    timezone: 'Asia/Tehran',
    forecast_days: '7',
    wind_speed_unit: 'kmh',
  })
  const res = await fetch(`${FORECAST_URL}?${params}`)
  if (!res.ok) throw new Error(`open-meteo status ${res.status}`)
  const data = await res.json() as Record<string, any>
  const currentRaw = data.current || {}
  const hourly = data.hourly || {}
  const dailyRaw = data.daily || {}
  const now = new Date(tehranNow().toISOString().slice(0, 19))
  const hourlyTimes: string[] = hourly.time || []
  let nearest = 0
  let bestDelta: number | null = null
  for (let i = 0; i < hourlyTimes.length; i++) {
    const moment = new Date(`${hourlyTimes[i]}Z`)
    if (Number.isNaN(moment.getTime())) continue
    const delta = Math.abs(moment.getTime() - now.getTime())
    if (bestDelta === null || delta < bestDelta) { bestDelta = delta; nearest = i }
  }
  const code = currentRaw.weather_code
  const vis = at<number>(hourly.visibility || [], nearest)
  const current = {
    temp_c: currentRaw.temperature_2m ?? null,
    feels_like_c: currentRaw.apparent_temperature ?? null,
    humidity: currentRaw.relative_humidity_2m ?? null,
    wind_kmh: currentRaw.wind_speed_10m ?? null,
    wind_dir: currentRaw.wind_direction_10m ?? null,
    pressure_hpa: currentRaw.pressure_msl ?? null,
    visibility_km: vis !== undefined && vis !== null ? vis / 1000 : null,
    uv_index: at<number>(hourly.uv_index || [], nearest) ?? null,
    weather_code: code ?? null,
    group: groupFromCode(code),
    observed_at: currentRaw.time ?? null,
  }
  const daily: Record<string, any>[] = []
  const dtimes: string[] = dailyRaw.time || []
  for (let i = 0; i < dtimes.length; i++) {
    const dayCode = at<number>(dailyRaw.weather_code || [], i)
    daily.push({
      date: dtimes[i],
      weather_code: dayCode ?? null,
      group: groupFromCode(dayCode),
      temp_max_c: at(dailyRaw.temperature_2m_max || [], i) ?? null,
      temp_min_c: at(dailyRaw.temperature_2m_min || [], i) ?? null,
      precip_mm: at(dailyRaw.precipitation_sum || [], i) ?? null,
      precip_probability_pct: at(dailyRaw.precipitation_probability_max || [], i) ?? null,
    })
  }
  return {
    service: 'open-meteo',
    member: 'open-meteo',
    current,
    daily,
    sunrise: at<string>(dailyRaw.sunrise || [], 0) ?? null,
    sunset: at<string>(dailyRaw.sunset || [], 0) ?? null,
    uv_index: at<number>(dailyRaw.uv_index_max || [], 0) ?? null,
    observed_at: current.observed_at,
    error: null as string | null,
  }
}

async function fetchHourly(lat: number, lon: number, hours = 24): Promise<Record<string, any>[]> {
  if (hours <= 0) return []
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    hourly: 'temperature_2m,apparent_temperature,weather_code,precipitation,precipitation_probability,wind_speed_10m,uv_index,is_day',
    timezone: 'Asia/Tehran',
    forecast_hours: String(hours),
    wind_speed_unit: 'kmh',
  })
  const aqParams = new URLSearchParams({
    latitude: String(lat), longitude: String(lon),
    hourly: 'european_aqi', timezone: 'Asia/Tehran',
    forecast_days: String(Math.floor(hours / 24) + 2),
  })
  const [res, aqRes] = await Promise.allSettled([
    fetch(`${FORECAST_URL}?${params}`),
    fetch(`${AIR_QUALITY_URL}?${aqParams}`),
  ])
  if (res.status !== 'fulfilled' || !res.value.ok) throw new Error('open-meteo hourly failed')
  const data = await res.value.json() as Record<string, any>
  const aqiByTime = new Map<string, number | null>()
  if (aqRes.status === 'fulfilled' && aqRes.value.ok) {
    const aq = await aqRes.value.json() as Record<string, any>
    const ah = aq.hourly || {}
    const atimes: string[] = ah.time || []
    const avals: (number | null)[] = ah.european_aqi || []
    for (let i = 0; i < atimes.length && i < avals.length; i++) aqiByTime.set(atimes[i], avals[i])
  }
  const h = data.hourly || {}
  const times: string[] = h.time || []
  const out: Record<string, unknown>[] = []
  for (let i = 0; i < Math.min(times.length, hours); i++) {
    const t = times[i]
    const isDay = at<number>(h.is_day || [], i)
    out.push({
      time: t,
      temp_c: at(h.temperature_2m || [], i) ?? null,
      feels_like_c: at(h.apparent_temperature || [], i) ?? null,
      weather_code: at(h.weather_code || [], i) ?? null,
      precip_mm: at(h.precipitation || [], i) ?? null,
      precip_probability_pct: at(h.precipitation_probability || [], i) ?? null,
      wind_kmh: at(h.wind_speed_10m || [], i) ?? null,
      uv_index: at(h.uv_index || [], i) ?? null,
      aqi: aqiByTime.get(t) ?? null,
      is_day: isDay === undefined || isDay === null ? null : Boolean(isDay),
    })
  }
  return out
}

async function fetchAirQuality(lat: number, lon: number) {
  const params = new URLSearchParams({
    latitude: String(lat), longitude: String(lon),
    current: 'european_aqi,pm2_5', timezone: 'Asia/Tehran',
  })
  const res = await fetch(`${AIR_QUALITY_URL}?${params}`)
  if (!res.ok) return null
  return await res.json() as Record<string, any>
}

async function searchPlaces(query: string, count: number) {
  const params = new URLSearchParams({ name: query, count: String(count), language: 'en', format: 'json' })
  const res = await fetch(`${GEOCODING_URL}?${params}`)
  if (!res.ok) throw new Error(`geocoding status ${res.status}`)
  const data = await res.json() as Record<string, any>
  return (data.results || []).map((hit: Record<string, unknown>) => ({
    name: hit.name ?? null,
    admin1: hit.admin1 ?? null,
    country: hit.country ?? null,
    lat: hit.latitude ?? null,
    lon: hit.longitude ?? null,
    population: hit.population ?? null,
    timezone: hit.timezone ?? null,
  }))
}

function buildHighlights(current: Record<string, any>, daily: Record<string, any>[], aqi: number | null): string[] {
  const notes: string[] = []
  const group = current.group
  const code = current.weather_code
  if (group === 'storm' || [95, 96, 99].includes(Number(code))) notes.push('Thunderstorm in effect — avoid outdoor exposure.')
  else if (group === 'snow') notes.push('Snow in effect — expect slippery surfaces.')
  else if (group === 'rain' || group === 'drizzle') notes.push('Precipitation in effect — take rain gear.')
  if (current.uv_index !== null && current.uv_index !== undefined && Number(current.uv_index) >= 8) notes.push(`Very high UV (${current.uv_index}) — use sun protection.`)
  if (current.wind_kmh !== null && current.wind_kmh !== undefined && Number(current.wind_kmh) >= 50) notes.push(`Strong wind at ${current.wind_kmh} km/h.`)
  if (current.temp_c !== null && current.temp_c !== undefined && Number(current.temp_c) <= 0) notes.push('Freezing temperatures — dress warmly.')
  if (aqi !== null && aqi > 60) notes.push(`Poor air quality (European AQI ${aqi}) — sensitive groups should limit outdoor exertion.`)
  const today = daily[0] || {}
  const chance = today.precip_probability_pct
  if (chance !== null && chance !== undefined && Number(chance) >= 50 && Number(today.precip_mm || 0) < 10) {
    const kind = [71, 73, 75, 77, 85, 86].includes(Number(today.weather_code)) ? 'snow' : 'rain'
    notes.push(`${chance}% chance of ${kind} today.`)
  }
  if (Number(today.precip_mm || 0) >= 10) notes.push(`Heavy rain expected today (${today.precip_mm} mm).`)
  const tomorrow = daily[1] || {}
  if (Number(tomorrow.precip_mm || 0) >= 5 && Number(today.precip_mm || 0) < 10) notes.push(`Rain expected tomorrow (${tomorrow.precip_mm} mm).`)
  return notes
}

function buildSummary(current: Record<string, any>, daily: Record<string, any>[]): string | null {
  const temp = current.temp_c
  if (temp === null || temp === undefined) return null
  let text = `${temp}°C and ${label(current.weather_code).toLowerCase()}`
  if (current.feels_like_c !== null && current.feels_like_c !== undefined && Math.abs(Number(current.feels_like_c) - Number(temp)) >= 2) {
    text += ` (feels like ${current.feels_like_c}°C)`
  }
  if (current.wind_kmh !== null && current.wind_kmh !== undefined) {
    text += `, wind ${current.wind_kmh} km/h`
    const dir = compass(current.wind_dir)
    if (dir) text += ` from the ${dir}`
  }
  if (daily.length) {
    const today = daily[0]
    if (today.temp_max_c !== null && today.temp_max_c !== undefined && today.temp_min_c !== null && today.temp_min_c !== undefined) {
      text += `. Today ${today.temp_min_c}–${today.temp_max_c}°C`
    }
  }
  return text + '.'
}

async function getLocationWeather(env: Env, lat: number, lon: number, days: number, hours: number, place: Record<string, any> | null) {
  const [pointRes, hourlyRes, aqRes] = await Promise.allSettled([
    fetchPoint(lat, lon),
    fetchHourly(lat, lon, hours),
    fetchAirQuality(lat, lon),
  ])
  const hourlyRaw = hourlyRes.status === 'fulfilled' ? (hourlyRes.value as Record<string, any>[]) : []
  const hourly: Record<string, any>[] = hourlyRaw.map((h) => ({ ...h, label_en: label(h.weather_code) }))
  const point = pointRes.status === 'fulfilled' ? pointRes.value : null
  const aqRaw = aqRes.status === 'fulfilled' ? aqRes.value : null
  const aqiVal = aqRaw?.current?.european_aqi ?? null
  const airQuality = aqRaw?.current ? { aqi: aqiVal, pm25: aqRaw.current.pm2_5 ?? null, category: aqiCategory(aqiVal) } : null
  const rawCurrent: Record<string, any> = point?.current ? { ...point.current } : {}
  const daily = (point?.daily || []).slice(0, days).map((d) => ({ ...d, label_en: label(d.weather_code) }))
  let uv = rawCurrent.uv_index ?? point?.uv_index ?? null
  const current = rawCurrent.temp_c !== null && rawCurrent.temp_c !== undefined ? {
    ...rawCurrent,
    temp_f: Math.round((Number(rawCurrent.temp_c) * 9 / 5 + 32) * 10) / 10,
    label_en: label(rawCurrent.weather_code),
    wind_compass: compass(rawCurrent.wind_dir),
    uv_index: uv,
    uv_label: uvLabel(uv),
    is_day: hourly[0]?.is_day ?? null,
  } : null
  const state = await loadState(env)
  const nearest = nearestCity(state, lat, lon)
  const providers = { sources_ok: point ? ['open-meteo'] : [], sources_failed: point ? [] : ['open-meteo'], agreement: {} }
  return {
    location: {
      lat, lon,
      name: place?.name || nearest?.name_en || null,
      admin1: place?.admin1 ?? null,
      country: place?.country ?? null,
      timezone: 'Asia/Tehran',
      nearest_city: nearest,
      matched_city: Boolean(nearest && nearest.distance_km <= 10),
    },
    current,
    sun: { sunrise: point?.sunrise ?? null, sunset: point?.sunset ?? null },
    air_quality: airQuality,
    hourly,
    daily,
    highlights: current ? buildHighlights(current, daily, airQuality ? Number(airQuality.aqi) : null) : [],
    summary: current ? buildSummary(current, daily) : null,
    providers,
    generated_at: nowIso(),
    cached: false,
  }
}

async function syncAllCities(env: Env) {
  const snapshot = await loadState(env)
  const results = await Promise.allSettled(snapshot.cities.map(async (city) => ({ city, point: await fetchPoint(Number(city.lat), Number(city.lon)) })))
  const ok: { city: City; point: Awaited<ReturnType<typeof fetchPoint>> }[] = []
  for (const r of results) if (r.status === 'fulfilled') ok.push(r.value)
  const now = nowIso()
  await mutateState(env, (state) => {
    state.cities = snapshot.cities
    state.current_weather = snapshot.current_weather
    state.daily_forecast = snapshot.daily_forecast
    state.city_extras = snapshot.city_extras
    state.sync_meta = snapshot.sync_meta
    for (const { city, point } of ok) {
      const c = point.current
      const cw: CurrentRow = {
        city_id: city.id,
        temp_c: c.temp_c, feels_like_c: c.feels_like_c, weather_code: c.weather_code,
        humidity: c.humidity, wind_kmh: c.wind_kmh, wind_dir: c.wind_dir,
        updated_at: now, provider: 'open-meteo',
      }
      state.current_weather = state.current_weather.filter((x) => Number(x.city_id) !== Number(city.id))
      state.current_weather.push(cw)
      state.daily_forecast = state.daily_forecast.filter((x) => Number(x.city_id) !== Number(city.id))
      for (const d of point.daily) {
        state.daily_forecast.push({
          city_id: city.id, date: d.date, weather_code: d.weather_code,
          temp_max_c: d.temp_max_c, temp_min_c: d.temp_min_c, precip_mm: d.precip_mm,
          precip_probability_pct: d.precip_probability_pct,
        })
      }
      const extras: ExtraRow = {
        city_id: city.id,
        aqi: null,
        pm25: null,
        sunrise: point.sunrise,
        sunset: point.sunset,
        uv_index: point.uv_index,
        visibility_km: c.visibility_km,
        pressure_hpa: c.pressure_hpa,
        providers_json: JSON.stringify({ sources_ok: ['open-meteo'], sources_failed: [], agreement: {} }),
        updated_at: now,
        aqi_updated_at: null,
      }
      state.city_extras = state.city_extras.filter((x) => Number(x.city_id) !== Number(city.id))
      state.city_extras.push(extras)
    }
    const meta = state.sync_meta.find((m) => m.key === 'last_sync')
    if (meta) meta.value = now
    else state.sync_meta.push({ key: 'last_sync', value: now })
  })
  return { ok: true, cities: ok.length, failed: snapshot.cities.length - ok.length, last_sync: now }
}

const app = new Hono<{ Bindings: Env; Variables: Vars }>()

app.use('*', async (c, next) => {
  const origins = (c.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const handler = cors({
    origin: (origin) => {
      if (!origin) return origins[0] || '*'
      if (origins.includes(origin)) return origin
      if (origin.endsWith('.workers.dev') && origin.includes('wegent')) return origin
      if (origins.includes('*')) return origin
      return origins[0] || ''
    },
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type', 'X-API-Key', 'X-Account-Token', 'X-Admin-Token'],
    exposeHeaders: ['X-Account-Id', 'X-Account-Token'],
    credentials: true,
  })
  return handler(c, next)
})

app.use('*', async (c, next) => {
  const path = new URL(c.req.url).pathname
  const method = c.req.method
  if (!path.startsWith('/api') || path === '/api/health' || method === 'OPTIONS') {
    return next()
  }
  const skipCreate = path === '/api/auth/login' || path.startsWith('/api/admin/') || path.startsWith('/api/account/api-keys')
  const token = extractToken(c.req.raw)
  let user: Account | null = null
  let isNew = false
  let issuedToken: string | null = null
  const snapshot = await loadState(c.env)
  user = await resolvePresentedToken(snapshot, token, false)

  if (user) {
    await mutateState(c.env, async (state) => {
      const resolved = await resolvePresentedToken(state, token, true)
      if (resolved) Object.assign(user!, { last_seen_at: resolved.last_seen_at })
    })
  } else if (!skipCreate) {
    issuedToken = randomToken(32)
    const hash = await sha256Hex(issuedToken)
    const now = nowIso()
    const newUser = await mutateState(c.env, (state) => {
      const u: Account = {
        id: state.nextUserId++,
        email: null, password_hash: null, display_name: 'Guest', first_name: '', last_name: '',
        is_admin: 0, kind: 'guest', created_at: now, last_seen_at: now,
      }
      state.users.push(u)
      state.sessions.push({
        token_hash: hash, user_id: u.id, created_at: now,
        expires_at: new Date(Date.now() + 90 * 86400 * 1000).toISOString(), last_seen_at: now,
      })
      return { ...u }
    })
    user = newUser
    isNew = true
    token && undefined
  }

  c.set('account', user ?? undefined)
  c.set('accountToken', issuedToken || token || undefined)
  c.set('isNewAccount', isNew)

  await next()

  if (isNew && issuedToken && user) {
    c.header('Set-Cookie', `${COOKIE_NAME}=${issuedToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${90 * 86400}`)
    c.header('X-Account-Id', String(user.id))
    c.header('X-Account-Token', issuedToken)
  }
  const metered = !(path.startsWith('/api/auth') || path.startsWith('/api/admin') || path.startsWith('/api/account/'))
  if (user && metered) {
    const status = c.res.status
    const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || c.req.header('cf-connecting-ip') || null
    await mutateState(c.env, (state) => {
      state.usage_events.push({
        id: state.nextUsageId++,
        user_id: user!.id,
        endpoint: endpointLabel(path),
        method,
        status_code: status,
        cost_units: costFor(method, path),
        ip_address: ip,
        created_at: nowIso(),
      })
    })
  }
})

app.get('/api/health', async (c) => {
  const state = await loadState(c.env)
  const last = state.sync_meta.find((m) => m.key === 'last_sync')
  return c.json({ ok: true, cities: state.cities.length, last_sync: last?.value ?? null })
})

app.get('/api/cities', async (c) => {
  const state = await loadState(c.env)
  const today = tehranToday()
  const nowHm = tehranHm()
  const rows = state.cities
    .filter((city) => Number(city.important) === 1)
    .sort((a, b) => a.name_en.localeCompare(b.name_en))
    .map((city) => {
      const cur = state.current_weather.find((w) => Number(w.city_id) === Number(city.id))
      const d = state.daily_forecast.find((x) => Number(x.city_id) === Number(city.id) && x.date === today)
      const e = state.city_extras.find((x) => Number(x.city_id) === Number(city.id))
      const sunrise = e?.sunrise ? String(e.sunrise) : null
      const sunset = e?.sunset ? String(e.sunset) : null
      const isDay = sunrise && sunset && sunrise.length >= 16 && sunset.length >= 16
        ? sunrise.slice(11, 16) <= nowHm && nowHm < sunset.slice(11, 16)
        : null
      return {
        ...city,
        temp_c: cur?.temp_c ?? null,
        feels_like_c: cur?.feels_like_c ?? null,
        weather_code: cur?.weather_code ?? null,
        humidity: cur?.humidity ?? null,
        wind_kmh: cur?.wind_kmh ?? null,
        wind_dir: cur?.wind_dir ?? null,
        weather_updated_at: cur?.updated_at ?? null,
        today_precip_probability_pct: d?.precip_probability_pct ?? null,
        label_en: label(cur?.weather_code),
        is_day: isDay,
      }
    })
  return c.json({ cities: rows })
})

app.get('/api/forecast', async (c) => {
  const state = await loadState(c.env)
  const todayDate = new Date(`${tehranToday()}T00:00:00Z`)
  const dates: Date[] = []
  for (let i = 0; i < 6; i++) { const d = new Date(todayDate); d.setUTCDate(d.getUTCDate() + i); dates.push(d) }
  const dateStrs = dates.map((d) => d.toISOString().slice(0, 10))
  const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const columns = [
    { key: 'today', label: 'Today', date: dateStrs[0] },
    { key: 'tomorrow', label: 'Tomorrow', date: dateStrs[1] },
    ...dates.slice(2).map((d) => ({ key: d.toISOString().slice(0, 10), label: weekdayNames[d.getUTCDay()], date: d.toISOString().slice(0, 10) })),
  ]
  const cities = state.cities.filter((x) => Number(x.important) === 1).sort((a, b) => a.name_en.localeCompare(b.name_en))
  const rows = cities.map((city) => {
    const days: Record<string, unknown> = {}
    for (const col of columns) {
      const row = state.daily_forecast.find((f) => Number(f.city_id) === Number(city.id) && f.date === col.date)
      days[col.key] = row ? {
        date: row.date,
        weather_code: row.weather_code ?? null,
        label_en: label(row.weather_code),
        temp_max_c: row.temp_max_c ?? null,
        temp_min_c: row.temp_min_c ?? null,
        precip_mm: row.precip_mm ?? null,
        precip_probability_pct: row.precip_probability_pct ?? null,
      } : null
    }
    return { slug: city.slug, name_en: city.name_en, days }
  })
  return c.json({ columns, rows })
})

app.get('/api/cities/:slug', async (c) => {
  const state = await loadState(c.env)
  const slug = c.req.param('slug')
  const city = state.cities.find((x) => x.slug === slug)
  if (!city) return c.json({ detail: 'City not found' }, 404)
  const today = tehranToday()
  const current = state.current_weather.find((w) => Number(w.city_id) === Number(city.id)) || null
  const daily = state.daily_forecast
    .filter((d) => Number(d.city_id) === Number(city.id) && d.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 7)
  const extra = state.city_extras.find((e) => Number(e.city_id) === Number(city.id))
  let providersJson: unknown = null
  if (extra?.providers_json) {
    try { providersJson = JSON.parse(String(extra.providers_json)) } catch { providersJson = null }
  }
  const extras: Record<string, unknown> = {}
  if (extra) {
    for (const [k, v] of Object.entries(extra)) if (k !== 'providers_json' && k !== 'city_id') extras[k] = v
  }
  let hourlyRaw: Record<string, any>[] = []
  try { hourlyRaw = await fetchHourly(Number(city.lat), Number(city.lon), 24) } catch { hourlyRaw = [] }
  let isDay: boolean | null = hourlyRaw[0]?.is_day ?? null
  if (isDay === null && extra?.sunrise && extra?.sunset) {
    const sr = String(extra.sunrise), ss = String(extra.sunset)
    if (sr.length >= 16 && ss.length >= 16) isDay = sr.slice(11, 16) <= tehranHm() && tehranHm() < ss.slice(11, 16)
  }
  const account = c.get('account')
  return c.json({
    city: { id: city.id, slug: city.slug, name_en: city.name_en, lat: city.lat, lon: city.lon },
    current: current ? { ...current, label_en: label(current.weather_code), is_day: isDay } : null,
    hourly: hourlyRaw.map((h) => ({ ...h, label_en: label(h.weather_code) })),
    daily: daily.map((d) => ({ ...d, label_en: label(d.weather_code) })),
    extras: { ...extras, providers: account?.is_admin ? providersJson : null },
  })
})

app.get('/api/location/search', async (c) => {
  const q = c.req.query('q') || ''
  const count = Math.min(Math.max(Number(c.req.query('count') || 5), 1), 10)
  if (!q.trim()) return c.json({ detail: 'q is required' }, 400)
  try {
    return c.json({ query: q, results: await searchPlaces(q, count) })
  } catch (err) {
    return c.json({ detail: `Geocoding failed: ${err instanceof Error ? err.message : String(err)}` }, 502)
  }
})

async function resolveLocation(latParam: string | null, lonParam: string | null, q?: string) {
  if ((latParam === null) !== (lonParam === null)) throw new Error('Provide both lat and lon, or neither')
  if (latParam !== null && lonParam !== null) {
    const lat = Number(latParam), lon = Number(lonParam)
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) throw new Error('invalid coordinates')
    return { lat, lon, place: null as Record<string, any> | null }
  }
  if (q) {
    const hits = await searchPlaces(q, 1)
    if (!hits.length) throw new Error(`Place not found: ${q}`)
    return { lat: Number(hits[0].lat), lon: Number(hits[0].lon), place: hits[0] }
  }
  throw new Error('Provide lat and lon, or q=<place name>')
}

app.get('/api/location', async (c) => {
  try {
    const q = c.req.query('q')
    const resolved = await resolveLocation(c.req.query('lat') ?? null, c.req.query('lon') ?? null, q)
    const days = Math.min(Math.max(Number(c.req.query('days') || 7), 1), 7)
    const hours = Math.min(Math.max(Number(c.req.query('hours') || 24), 0), 48)
    return c.json(await getLocationWeather(c.env, resolved.lat, resolved.lon, days, hours, resolved.place))
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const status = msg.startsWith('Place not found') ? 404 : msg.includes('failed') ? 502 : 400
    return c.json({ detail: msg }, status as 400)
  }
})

app.get('/api/weather', async (c) => {
  try {
    const q = c.req.query('q')
    const resolved = await resolveLocation(c.req.query('lat') ?? null, c.req.query('lon') ?? null, q)
    const days = Math.min(Math.max(Number(c.req.query('days') || 7), 1), 7)
    const hours = Math.min(Math.max(Number(c.req.query('hours') || 24), 0), 48)
    return c.json(await getLocationWeather(c.env, resolved.lat, resolved.lon, days, hours, resolved.place))
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const status = msg.startsWith('Place not found') ? 404 : msg.includes('failed') ? 502 : 400
    return c.json({ detail: msg }, status as 400)
  }
})

app.post('/api/location', async (c) => {
  try {
    const body = await c.req.json<{ lat?: number; lon?: number; q?: string; days?: number; hours?: number }>()
    const latParam = body.lat !== undefined && body.lat !== null ? String(body.lat) : null
    const lonParam = body.lon !== undefined && body.lon !== null ? String(body.lon) : null
    const resolved = await resolveLocation(latParam, lonParam, body.q)
    const days = Math.min(Math.max(Number(body.days || 7), 1), 7)
    const hours = Math.min(Math.max(Number(body.hours ?? 24), 0), 48)
    return c.json(await getLocationWeather(c.env, resolved.lat, resolved.lon, days, hours, resolved.place))
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const status = msg.startsWith('Place not found') ? 404 : msg.includes('failed') ? 502 : 400
    return c.json({ detail: msg }, status as 400)
  }
})

app.post('/api/sync', async (c) => {
  try {
    return c.json(await syncAllCities(c.env))
  } catch (err) {
    return c.json({ detail: err instanceof Error ? err.message : String(err) }, 500)
  }
})

app.get('/api/auth/me', async (c) => {
  const user = c.get('account')
  if (!user) return c.json({ detail: 'No account' }, 401)
  const state = await loadState(c.env)
  return c.json({ account: publicAccount(user), usage: usageSummary(state, user.id, false) })
})

app.get('/api/account/usage', async (c) => {
  const user = c.get('account')
  if (!user) return c.json({ detail: 'No account' }, 401)
  const state = await loadState(c.env)
  return c.json({ account: publicAccount(user), usage: usageSummary(state, user.id, true) })
})

function requireRegistered(c: { get: (k: 'account') => Account | undefined }): Account | Response {
  const user = c.get('account')
  if (!user) return new Response(JSON.stringify({ detail: 'Sign in required' }), { status: 401, headers: { 'Content-Type': 'application/json' } })
  if ((user.kind ?? 'guest') !== 'user') {
    return new Response(JSON.stringify({ detail: 'Create an account to use API keys' }), { status: 403, headers: { 'Content-Type': 'application/json' } })
  }
  return user
}

app.get('/api/account/api-keys', async (c) => {
  const user = c.get('account')
  if (!user) return c.json({ detail: 'Sign in required' }, 401)
  if ((user.kind ?? 'guest') !== 'user') return c.json({ detail: 'Create an account to use API keys' }, 403)
  const state = await loadState(c.env)
  const apiKeys = state.api_keys
    .filter((k) => Number(k.user_id) === Number(user.id))
    .sort((a, b) => Number(b.id) - Number(a.id))
    .map(publicApiKey)
  return c.json({ api_keys: apiKeys })
})

app.post('/api/account/api-keys', async (c) => {
  const user = c.get('account')
  if (!user) return c.json({ detail: 'Sign in required' }, 401)
  if ((user.kind ?? 'guest') !== 'user') return c.json({ detail: 'Create an account to use API keys' }, 403)
  let body: { name?: string } = {}
  try { body = await c.req.json() } catch { /* optional body */ }
  const fullKey = API_KEY_PREFIX + randomToken(32)
  const hash = await sha256Hex(fullKey)
  const now = nowIso()
  const row = await mutateState(c.env, (state) => {
    const r = {
      id: state.nextApiKeyId++,
      user_id: user.id,
      name: (body.name || '').trim(),
      key_hash: hash,
      key_prefix: fullKey.slice(0, 11),
      created_at: now,
      last_used_at: null,
      revoked_at: null,
    }
    state.api_keys.push(r)
    return r
  })
  return c.json({ ...publicApiKey(row), api_key: fullKey }, 201)
})

app.delete('/api/account/api-keys/:id', async (c) => {
  const user = c.get('account')
  if (!user) return c.json({ detail: 'Sign in required' }, 401)
  if ((user.kind ?? 'guest') !== 'user') return c.json({ detail: 'Create an account to use API keys' }, 403)
  const keyId = Number(c.req.param('id'))
  if (!Number.isFinite(keyId)) return c.json({ detail: 'API key not found' }, 404)
  const row = await mutateState(c.env, (state) => {
    const r = state.api_keys.find((k) => Number(k.id) === keyId && Number(k.user_id) === Number(user.id))
    if (!r) return null
    if (!r.revoked_at) r.revoked_at = nowIso()
    return { ...r }
  })
  if (!row) return c.json({ detail: 'API key not found' }, 404)
  return c.json(publicApiKey(row))
})

app.post('/api/auth/register', async (c) => {
  const user = c.get('account')
  if (!user) return c.json({ detail: 'No account' }, 401)
  let body: { email?: string; password?: string; display_name?: string } = {}
  try { body = await c.req.json() } catch { return c.json({ detail: 'Invalid body' }, 400) }
  const email = (body.email || '').trim().toLowerCase()
  const password = body.password || ''
  if (email.length < 3 || !email.includes('@')) return c.json({ detail: 'Enter a valid email address' }, 409)
  if (password.length < 8) return c.json({ detail: 'Password must be at least 8 characters' }, 400)
  const state = await loadState(c.env)
  if ((user.kind ?? 'guest') === 'user') return c.json({ detail: 'This account is already registered' }, 409)
  if (state.users.some((u) => String(u.email || '').toLowerCase() === email && Number(u.id) !== Number(user.id))) {
    return c.json({ detail: 'An account with this email already exists' }, 409)
  }
  const passwordHash = await hashPassword(password)
  const updated = await mutateState(c.env, (s) => {
    const u = s.users.find((x) => Number(x.id) === Number(user.id))
    if (!u) return null
    u.kind = 'user'
    u.email = email
    u.password_hash = passwordHash
    u.display_name = (body.display_name || '').trim() || u.display_name || email.split('@')[0]
    return { ...u }
  })
  if (!updated) return c.json({ detail: 'Account not found' }, 404)
  return c.json({ account: publicAccount(updated), token: c.get('accountToken') ?? null })
})

app.post('/api/auth/login', async (c) => {
  let body: { email?: string; password?: string } = {}
  try { body = await c.req.json() } catch { return c.json({ detail: 'Invalid body' }, 400) }
  const email = (body.email || '').trim().toLowerCase()
  const password = body.password || ''
  const state = await loadState(c.env)
  const user = state.users.find((u) => String(u.email || '').toLowerCase() === email)
  if (!user || !(await verifyPassword(password, user.password_hash))) return c.json({ detail: 'Invalid email or password' }, 401)
  const token = randomToken(32)
  const hash = await sha256Hex(token)
  const now = nowIso()
  await mutateState(c.env, (s) => {
    s.sessions.push({
      token_hash: hash, user_id: user.id, created_at: now,
      expires_at: new Date(Date.now() + 90 * 86400 * 1000).toISOString(), last_seen_at: now,
    })
  })
  c.header('Set-Cookie', `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${90 * 86400}`)
  c.header('X-Account-Token', token)
  c.header('X-Account-Id', String(user.id))
  return c.json({ account: publicAccount(user), token })
})

app.post('/api/auth/logout', async (c) => {
  const token = extractToken(c.req.raw)
  if (token) {
    const hash = await sha256Hex(token)
    await mutateState(c.env, (s) => { s.sessions = s.sessions.filter((x) => x.token_hash !== hash) })
  }
  c.header('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`)
  return c.json({ ok: true })
})

app.get('/api/admin/accounts', async (c) => {
  if (!c.env.ACCOUNTING_ADMIN_TOKEN) return c.json({ detail: 'Not found' }, 404)
  const token = c.req.header('X-Admin-Token') || ''
  if (token !== c.env.ACCOUNTING_ADMIN_TOKEN) return c.json({ detail: 'Invalid admin token' }, 401)
  const limit = Math.min(Math.max(Number(c.req.query('limit') || 100), 1), 500)
  const state = await loadState(c.env)
  const accounts = state.users.map((u) => {
    const evs = state.usage_events.filter((e) => Number(e.user_id) === Number(u.id))
    const total_units = evs.reduce((a, e) => a + Number(e.cost_units || 0), 0)
    const lastRequest = evs.reduce((m, e) => (!m || e.created_at > m ? e.created_at : m), '')
    return {
      id: u.id, kind: u.kind ?? 'guest', email: u.email ?? null, display_name: u.display_name ?? '',
      created_at: u.created_at, last_seen_at: u.last_seen_at,
      total_requests: evs.length, total_units, last_request_at: lastRequest || null,
    }
  }).sort((a, b) => b.total_units - a.total_units || a.id - b.id).slice(0, limit)
  return c.json({ generated_at: nowIso(), accounts })
})

app.notFound((c) => c.json({ detail: 'Not found' }, 404))

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(syncAllCities(env).catch(() => undefined))
  },
}

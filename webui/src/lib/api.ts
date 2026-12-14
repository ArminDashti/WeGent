const API_BASE = import.meta.env.VITE_API_URL ?? "";

/** Poll the API this often so open pages pick up each 15-min backend sync. */
export const REFRESH_INTERVAL_MS = 15 * 60 * 1000;

const TOKEN_KEY = "wegent_account_token";

function accountToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function rememberToken(res: Response) {
  const token = res.headers.get("X-Account-Token");
  if (token) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      // storage blocked: the session cookie still carries the account
    }
  }
}

export function clearAccountToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const token = accountToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    credentials: "same-origin",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  rememberToken(res);
  if (!res.ok) {
    let detail = "";
    try {
      detail = ((await res.json()) as { detail?: string }).detail ?? "";
    } catch {
      // non-JSON error body: fall through to the status line
    }
    throw new Error(detail || `${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<T>;
}

function get<T>(path: string): Promise<T> {
  return request<T>("GET", path);
}

export type CitySummary = {
  id: number;
  slug: string;
  name_en: string;
  lat: number;
  lon: number;
  temp_c: number | null;
  feels_like_c: number | null;
  weather_code: number | null;
  humidity: number | null;
  wind_kmh: number | null;
  label_en: string;
  weather_updated_at: string | null;
  /** Chance of precipitation today, % (0–100), from the daily forecast. */
  today_precip_probability_pct?: number | null;
  /** Daytime at the city right now (from stored sunrise/sunset); null if unknown. */
  is_day?: boolean | null;
};

export type DayCell = {
  date: string;
  weather_code: number | null;
  label_en: string;
  temp_max_c: number | null;
  temp_min_c: number | null;
  precip_mm: number | null;
  precip_probability_pct: number | null;
} | null;

export type ForecastResponse = {
  columns: { key: string; label: string; date: string }[];
  rows: {
    slug: string;
    name_en: string;
    name_fa?: string | null;
    days: Record<string, DayCell>;
  }[];
};

export type ProviderCurrent = {
  temp_c?: number | null;
  feels_like_c?: number | null;
  humidity?: number | null;
  wind_kmh?: number | null;
  pressure_hpa?: number | null;
  visibility_km?: number | null;
  uv_index?: number | null;
  group?: string | null;
};

export type ProviderMember = {
  service?: string | null;
  error?: string | null;
  observed_at?: string | null;
  current?: ProviderCurrent | null;
};

export type ProvidersPayload = {
  members?: Record<string, ProviderMember>;
  services?: Record<string, Record<string, unknown>>;
  agreement?: Record<string, { spread?: number | null; sources?: number }>;
  sources_ok?: string[];
  sources_failed?: { member: string; error: string }[];
  generated_at?: string;
};

export type CityDetail = {
  city: {
    id: number;
    slug: string;
    name_en: string;
    name_fa?: string | null;
    lat: number;
    lon: number;
  };
  current: {
    temp_c: number | null;
    feels_like_c: number | null;
    weather_code: number | null;
    humidity: number | null;
    wind_kmh: number | null;
    wind_dir: number | null;
    label_en: string;
    label_fa?: string | null;
    updated_at: string;
    is_day?: boolean | null;
  } | null;
  hourly: {
    time: string;
    temp_c: number | null;
    feels_like_c: number | null;
    weather_code: number | null;
    precip_mm: number | null;
    precip_probability_pct?: number | null;
    wind_kmh: number | null;
    uv_index: number | null;
    aqi: number | null;
    is_day: boolean | null;
    label_en: string;
    label_fa?: string | null;
  }[];
  daily: {
    date: string;
    weather_code: number | null;
    temp_max_c: number | null;
    temp_min_c: number | null;
    precip_mm: number | null;
    precip_probability_pct?: number | null;
    label_en: string;
    label_fa?: string | null;
  }[];
  extras: {
    aqi: number | null;
    pm25: number | null;
    sunrise: string | null;
    sunset: string | null;
    uv_index: number | null;
    visibility_km: number | null;
    pressure_hpa: number | null;
    providers: ProvidersPayload | null;
  };
};

export type Account = {
  id: number;
  kind: "guest" | "user";
  email: string | null;
  display_name: string;
  first_name: string;
  last_name: string;
  is_admin: boolean;
  created_at: string;
  last_seen_at: string;
};

export type UsageSummary = {
  total_requests: number;
  total_units: number;
  today_requests: number;
  today_units: number;
  last_7d_requests: number;
  last_7d_units: number;
  by_endpoint: { endpoint: string; requests: number; units: number }[];
  recent: {
    endpoint: string;
    method: string;
    status_code: number;
    cost_units: number;
    created_at: string;
  }[];
};

export type AccountResponse = { account: Account; usage: UsageSummary };

export type ApiKeySummary = {
  id: number;
  name: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

/** Full key is returned only once, at creation. */
export type CreatedApiKey = ApiKeySummary & { api_key: string };

/** One geocoding hit from `/api/location/search` (any place, worldwide). */
export type PlaceHit = {
  name: string | null;
  admin1: string | null;
  country: string | null;
  lat: number;
  lon: number;
  population?: number | null;
  timezone?: string | null;
};

/** Weather for an arbitrary point from `/api/location` (see `location.py`). */
export type LocationWeather = {
  location: {
    lat: number;
    lon: number;
    name: string | null;
    admin1: string | null;
    country: string | null;
    timezone?: string | null;
    nearest_city: { slug: string; name_en: string; distance_km: number } | null;
    matched_city: boolean;
  };
  current: {
    temp_c: number | null;
    feels_like_c?: number | null;
    humidity?: number | null;
    wind_kmh?: number | null;
    wind_compass?: string | null;
    uv_index?: number | null;
    uv_label?: string | null;
    weather_code: number | null;
    label_en: string;
    is_day?: boolean | null;
  } | null;
  sun: { sunrise: string | null; sunset: string | null };
  air_quality: { aqi: number | null; pm25?: number | null; category: string | null } | null;
  hourly: {
    time: string;
    temp_c: number | null;
    weather_code: number | null;
    precip_probability_pct?: number | null;
    label_en: string;
    is_day?: boolean | null;
  }[];
  daily: {
    date: string;
    weather_code: number | null;
    temp_max_c: number | null;
    temp_min_c: number | null;
    precip_mm?: number | null;
    precip_probability_pct?: number | null;
    label_en: string;
  }[];
  highlights: string[];
  summary: string | null;
  generated_at?: string;
  cached?: boolean;
};

export const api = {
  health: () => get<{ ok: boolean; cities: number; last_sync: string | null }>("/api/health"),
  cities: () => get<{ cities: CitySummary[] }>("/api/cities"),
  searchPlaces: (q: string, count = 10) =>
    get<{ query: string; results: PlaceHit[] }>(
      `/api/location/search?q=${encodeURIComponent(q)}&count=${count}`,
    ),
  location: (lat: number, lon: number) =>
    get<LocationWeather>(`/api/location?lat=${lat}&lon=${lon}`),
  forecast: () => get<ForecastResponse>("/api/forecast"),
  city: (slug: string) => get<CityDetail>(`/api/cities/${slug}`),
  usage: () => get<AccountResponse>("/api/account/usage"),
  me: () => get<AccountResponse>("/api/auth/me"),
  apiKeys: () => get<{ api_keys: ApiKeySummary[] }>("/api/account/api-keys"),
  createApiKey: (name?: string) =>
    request<CreatedApiKey>("POST", "/api/account/api-keys", { name: name?.trim() || undefined }),
  revokeApiKey: (id: number) => request<ApiKeySummary>("DELETE", `/api/account/api-keys/${id}`),
  register: (body: { email: string; password: string; display_name?: string }) =>
    request<{ account: Account; token: string | null }>("POST", "/api/auth/register", body),
  login: (body: { email: string; password: string }) =>
    request<{ account: Account; token: string }>("POST", "/api/auth/login", body),
  logout: async () => {
    try {
      await request<{ ok: boolean }>("POST", "/api/auth/logout");
    } finally {
      clearAccountToken();
    }
  },
};

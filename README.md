# Wegent

Iran-focused weather WebUI + REST API. Dark+ and light themes (sidebar toggle, follows the OS by default), SQLite cache. No login required — every visitor gets an automatic guest account and their usage is accounted (see [Accounts & usage accounting](#accounts--usage-accounting)).

## Stack

| Piece | Tech |
|-------|------|
| API | FastAPI + SQLite + APScheduler |
| WebUI | Vite + React + Tailwind + Leaflet |
| Weather | Open-Meteo (ECMWF/GFS/ICON) + OpenWeatherMap + Tomorrow.io + Visual Crossing + MET Norway + 7Timer! + wttr.in + NASA POWER |

## How the answer is aggregated

The stored current conditions and daily forecast are a consensus, not a single
provider's output. On each sync the API queries every reachable source, then:

1. Averages members of the same service (the four Open-Meteo model runs count
   as one vote).
2. Combines numeric fields across services with a trimmed mean — with four or
   more services the coldest and warmest values are dropped, so one bad source
   cannot move the answer.
3. Reduces conditions to clear / cloudy / fog / drizzle / rain / snow / storm,
   votes per service, and maps the winner back to a WMO code.
4. Aligns daily rows by Tehran-local date and applies the same rules.
5. When `OPENCODE_API_KEY` is configured, sends every provider response to
   the OpenCode Go LLM, whose validated JSON decision is the final answer
   (see [LLM final decision](#llm-final-decision-opencode-go)).

NASA POWER is reanalysis and typically lags, so it is reported as a reference
member but excluded from the answer when its latest sample is older than
`AGGREGATE_MAX_AGE_HOURS` (default 6). The city page lists every provider and
the temperature spread across services.

## Secrets (Infisical)

Project: **Example Project** · env: **dev** · path: `/`

| Name | Use |
|------|-----|
| `OPENWEATHERMAP_API_KEY` | Aggregated current + 3-hourly forecast |
| `TOMORROW_API_KEY` | Aggregated current + daily forecast |
| `VISUALCROSSING_API_KEY` | Aggregated current + daily forecast |
| `OPENCODE_API_KEY` | OpenCode Go LLM final decision (see below) |

Open-Meteo, MET Norway, 7Timer!, wttr.in and NASA POWER need no key, so the
consensus still works when the commercial keys are absent. Copy `.env.example` →
`.env` and fill names from Infisical (never commit `.env`).

### LLM final decision (OpenCode Go)

When `OPENCODE_API_KEY` is set (and `LLM_CONSENSUS_ENABLED` is not `false`),
every aggregation — seeded-city sync every 15 minutes and live location
lookups — sends all normalized provider responses to the OpenCode Go model
(`OPENCODE_MODEL`, default `deepseek-v4.1-flash`, via the OpenAI-compatible
`https://opencode.ai/inference/go/openai/v1/chat/completions`). The model's
JSON decision becomes the stored current conditions and daily forecast, and
the provider string records it as `llm:<model>+<sources…>`; the model's
`confidence`/`reasoning` and any failure are kept under
`providers.llm` in the admin-only consensus breakdown.

The decision is validated against the evidence before it is stored
(`api/app/llm_consensus.py`): numeric values are clamped to the range the
providers reported for that field/date, weather codes must be valid WMO
codes matching their family, daily dates come from the provider responses,
and `temp_min_c <= temp_max_c` is enforced. Any LLM failure (no key,
timeout `LLM_TIMEOUT_SECONDS` default 60, malformed reply) falls back to
the deterministic trimmed-mean consensus unchanged. Note: an
`OPENCODE_API_KEY` already set in the OS environment takes precedence over
`.env` when running without Docker (pydantic-settings order); in Docker
the compose `env_file` value is used.

## Run (Docker)

```bash
docker compose up -d --build --force-recreate
```

- WebUI: http://localhost:8781
- API: http://localhost:8780/api/health

Refresh cadence: the API calls every weather provider for all seeded cities
every 15 minutes (`SYNC_INTERVAL_MINUTES=15`; air-quality extras refresh at
the same cadence, `EXTRAS_TTL_MINUTES=15`), and open WebUI pages silently
re-fetch from the API every 15 minutes. The first sync runs at startup.

## Run (local)

```bash
# API
cd api
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
$env:SQLITE_PATH="..\data\wegent.db"
.\.venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8780

# WebUI
cd webui
npm install --prefer-offline --no-audit --no-fund
npm run dev
```

## Pages

- `/` — Iran map + current temps for important cities
- `/forecast` — grid: City, Today, Tomorrow, Su/Mo…
- `/cities/:slug` — city detail + per-provider consensus breakdown
- `/account` — sign in / sign up modal dialog over the current page (optional; guests keep browsing)
- `/my-account` — signed-in user's area: profile, API keys, usage accounting

## API

- `GET /api/health`
- `GET /api/cities`
- `GET /api/forecast`
- `GET /api/cities/{slug}`
- `POST /api/sync`
- `GET /api/auth/me`, `GET /api/account/usage` — current account + usage
- `POST /api/auth/register` / `/api/auth/login` / `/api/auth/logout` — optional
- `GET|POST /api/account/api-keys`, `DELETE /api/account/api-keys/{id}` — registered users' personal API keys (full key shown once at creation)

### Accounts & usage accounting

Using the app never requires login. On the first API call the server creates
a **guest account** for the caller (session cookie `wegent_account`, also returned
as the `X-Account-Token` response header for API clients, who can send it back
as `Authorization: Bearer <token>`) and records every request in
`usage_events` with a cost in units: cached reads = 1, city detail = 3,
live location lookups = 5, a manual sync = 10.

- Sign-in / sign-up (`/account`) is a **modal dialog** opened over the
  current page from the sidebar-bottom entry (visiting `/account` directly
  opens it over the map; closing it returns to the page behind). A signed-in
  user's profile, totals (today / last 7 days / all time), per-endpoint
  breakdown, recent activity and **API keys** live on **My account**
  (`/my-account`, via the sidebar-bottom entry: "Sign in" for guests, avatar
  + first/last name for signed-in users); guests opening `/my-account` get
  the sign-in modal.
- Registering **upgrades the same guest row**, so the usage history carries
  over; signing in is optional and only adds cross-device history.
- API keys (`wegent_…`) are minted per registered user from My account, shown
  once, and stored hashed. Send one as `Authorization: Bearer wegent_…` or
  `X-API-Key: wegent_…` to call the API as that user; revoke any time from the
  same page.
- Operators can get everyone’s totals (JSON) from
  `GET /api/admin/accounts` with header `X-Admin-Token: $ACCOUNTING_ADMIN_TOKEN`;
  the endpoint is disabled (404) while that env var is empty.
- A default admin is seeded on startup (`ADMIN_EMAIL` / `ADMIN_PASSWORD` /
  `ADMIN_FIRST_NAME` / `ADMIN_LAST_NAME`; local defaults
  `admin@wegent.local` / `admin@wegent.local` / `admin` / `admin`).
  Only admins (`is_admin`) see the city page’s “Answer consensus” provider
  breakdown (section 4 on `/cities/:slug`); the API also omits
  `extras.providers` for everyone else.

### Weather for any location

Pass a location — coordinates or a place name — and get one consensus answer
back. Unlike `/api/cities/{slug}` this does not need a seeded city: it runs
the same cross-provider aggregation live for the requested point and adds
hourly forecast, air quality, sun times, and plain-language advisories.

```bash
# by coordinates
curl "http://localhost:8780/api/location?lat=35.69439&lon=51.42151&days=7&hours=24"
# by place name (first geocoding hit)
curl "http://localhost:8780/api/location?q=Shiraz"
# same, as POST with a JSON body (also available as GET /api/weather)
curl -X POST http://localhost:8780/api/location \
  -H 'Content-Type: application/json' \
  -d '{"lat": 29.61, "lon": 52.54, "days": 3, "hours": 12}'
# resolve a name to candidate coordinates first
curl "http://localhost:8780/api/location/search?q=Tehran&count=3"
```

Parameters: `lat` (-90–90) + `lon` (-180–180), or `q` (place name);
`days` 1–7 (default 7), `hours` 0–48 (default 24). Errors: `400` when
neither/both-partial coordinates are given, `404` for an unknown place,
`422` for out-of-range values, `502` when no provider returns data.

Response (excerpt):

```json
{
  "location": {"lat": 35.69439, "lon": 51.42151, "name": "Tehran",
               "country": "Iran", "timezone": "Asia/Tehran",
               "nearest_city": {"slug": "tehran", "name_en": "Tehran", "distance_km": 3.0},
               "matched_city": true},
  "current": {"temp_c": -1.7, "temp_f": 28.9, "feels_like_c": -3.2,
              "humidity": 37.2, "wind_kmh": 11.7, "wind_compass": "NNW",
              "pressure_hpa": 1015.4, "visibility_km": 13.2,
              "uv_index": 0.0, "uv_label": "Low",
              "weather_code": 0, "label_en": "Clear", "group": "clear"},
  "sun": {"sunrise": "2026-12-10T07:02", "sunset": "2026-12-10T16:51"},
  "air_quality": {"aqi": 76, "pm25": 33.6, "category": "Poor"},
  "hourly": [{"time": "2026-12-10T00:00", "temp_c": 0.0, "precip_mm": 0.0,
              "precip_probability_pct": 10, "wind_kmh": 3.3, "label_en": "Clear"}],
  "daily": [{"date": "2026-12-10", "temp_max_c": 6.6, "temp_min_c": -2.5,
             "precip_mm": 0.0, "precip_probability_pct": 20,
             "label_en": "Clear", "sources": 4}],
  "highlights": ["Freezing temperatures — dress warmly.", "Poor air quality …"],
  "summary": "-1.7°C and clear, wind 11.7 km/h from the NNW. Today -2.5–6.6°C.",
  "providers": {"sources_ok": ["open-meteo", "…"], "sources_failed": [],
                "agreement": {"temp_c": {"spread": 18.0, "sources": 4}}},
  "cached": false
}
```

Notes: daily dates are Tehran-local (`Asia/Tehran`), matching the seeded-city
endpoints. Results are cached in memory per ~1 km cell for
`LOCATION_CACHE_MINUTES` (default 10; set `0` to disable) and returned with
`"cached": true`.
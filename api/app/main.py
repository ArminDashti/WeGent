from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.accounts import AccountMiddleware, ensure_admin_account, router as accounts_router
from app.config import settings
from app.db import get_db, init_db, loads
from app.location import get_location_weather, search_places
from app.seed import seed_cities
from app.providers import open_meteo
from app.sync import enrich_city, sync_all_cities
from app.weather_codes import label

TEHRAN = ZoneInfo("Asia/Tehran")
scheduler = AsyncIOScheduler()


async def _initial_sync() -> None:
    try:
        result = await sync_all_cities()
        print(f"initial aggregate sync: {result}")
    except Exception as exc:  # noqa: BLE001 — startup must not die on network blip
        print(f"initial sync failed: {exc}")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    seed_cities()
    ensure_admin_account()
    # Aggregating every source for every city takes longer than startup should
    # block, so prime the cache in the background; the DB keeps serving old rows.
    _app.state.initial_sync = asyncio.create_task(_initial_sync())
    scheduler.add_job(
        sync_all_cities,
        "interval",
        minutes=settings.sync_interval_minutes,
        id="wegent-sync",
        replace_existing=True,
    )
    scheduler.start()
    yield
    scheduler.shutdown(wait=False)


app = FastAPI(title="Wegent API", version="1.0.0", lifespan=lifespan)
origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=bool(origins),
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Account-Id", "X-Account-Token"],
)
app.add_middleware(AccountMiddleware)
app.include_router(accounts_router)


def _day_cell(row: dict | None) -> dict | None:
    if not row:
        return None
    code = row.get("weather_code")
    return {
        "date": row.get("date"),
        "weather_code": code,
        "label_en": label(code),
        "temp_max_c": row.get("temp_max_c"),
        "temp_min_c": row.get("temp_min_c"),
        "precip_mm": row.get("precip_mm"),
        "precip_probability_pct": row.get("precip_probability_pct"),
    }


@app.get("/api/health")
def health():
    with get_db() as conn:
        last = conn.execute(
            "SELECT value FROM sync_meta WHERE key = 'last_sync'"
        ).fetchone()
        count = conn.execute("SELECT COUNT(*) AS n FROM cities").fetchone()["n"]
    return {
        "ok": True,
        "cities": count,
        "last_sync": last["value"] if last else None,
    }


class LocationRequest(BaseModel):
    lat: float | None = Field(default=None, ge=-90, le=90)
    lon: float | None = Field(default=None, ge=-180, le=180)
    q: str | None = None
    days: int = Field(default=7, ge=1, le=7)
    hours: int = Field(default=24, ge=0, le=48)


async def _resolve_location(
    lat: float | None, lon: float | None, q: str | None
) -> tuple[float, float, dict | None]:
    if (lat is None) != (lon is None):
        raise HTTPException(400, "Provide both lat and lon, or neither")
    if lat is not None and lon is not None:
        return lat, lon, None
    if q:
        try:
            hits = await search_places(q, count=1)
        except Exception as exc:  # noqa: BLE001 — upstream geocoder down
            raise HTTPException(502, f"Geocoding failed: {exc}") from exc
        if not hits:
            raise HTTPException(404, f"Place not found: {q}")
        place = hits[0]
        return place["lat"], place["lon"], place
    raise HTTPException(400, "Provide lat and lon, or q=<place name>")


async def _location_response(
    lat: float | None, lon: float | None, q: str | None, days: int, hours: int
) -> dict:
    resolved_lat, resolved_lon, place = await _resolve_location(lat, lon, q)
    payload = await get_location_weather(
        resolved_lat, resolved_lon, days=days, hours=hours, place=place
    )
    if payload.get("current") is None:
        raise HTTPException(502, "No weather provider returned data for this location")
    return payload


@app.get("/api/location/search")
async def location_search(q: str = Query(min_length=1), count: int = Query(5, ge=1, le=10)):
    """Resolve a place name to candidate coordinates (free, no key)."""
    try:
        results = await search_places(q, count=count)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(502, f"Geocoding failed: {exc}") from exc
    return {"query": q, "results": results}


@app.get("/api/location")
@app.get("/api/weather")
async def location_weather(
    lat: float | None = Query(default=None, ge=-90, le=90),
    lon: float | None = Query(default=None, ge=-180, le=180),
    q: str | None = None,
    days: int = Query(default=7, ge=1, le=7),
    hours: int = Query(default=24, ge=0, le=48),
):
    """Weather for any location: coordinates (``lat``/``lon``) or place name (``q``)."""
    return await _location_response(lat, lon, q, days, hours)


@app.post("/api/location")
async def location_weather_post(body: LocationRequest):
    """Same as ``GET /api/location``, with parameters in a JSON body."""
    return await _location_response(body.lat, body.lon, body.q, body.days, body.hours)


@app.get("/api/cities")
def list_cities():
    today = datetime.now(TEHRAN).date().isoformat()
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT c.*, w.temp_c, w.feels_like_c, w.weather_code, w.humidity,
                   w.wind_kmh, w.wind_dir, w.updated_at AS weather_updated_at,
                   d.precip_probability_pct AS today_precip_probability_pct,
                   e.sunrise, e.sunset
            FROM cities c
            LEFT JOIN current_weather w ON w.city_id = c.id
            LEFT JOIN daily_forecast d ON d.city_id = c.id AND d.date = ?
            LEFT JOIN city_extras e ON e.city_id = c.id
            WHERE c.important = 1
            ORDER BY c.name_en
            """,
            (today,),
        ).fetchall()
    # Day/night from the stored sunrise/sunset window (Tehran-local), same
    # fallback city_detail uses — the home hero backdrop needs it per city.
    now_hm = datetime.now(TEHRAN).strftime("%H:%M")
    out = []
    for r in rows:
        d = dict(r)
        code = d.get("weather_code")
        d["label_en"] = label(code)
        sunrise, sunset = d.pop("sunrise", None), d.pop("sunset", None)
        d["is_day"] = (
            sunrise[11:16] <= now_hm < sunset[11:16]
            if sunrise and sunset and len(sunrise) >= 16 and len(sunset) >= 16
            else None
        )
        out.append(d)
    return {"cities": out}


@app.get("/api/forecast")
def forecast_grid():
    today = datetime.now(TEHRAN).date()
    dates = [today + timedelta(days=i) for i in range(6)]  # today..+5
    date_strs = [d.isoformat() for d in dates]
    weekday_names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

    with get_db() as conn:
        cities = [
            dict(r)
            for r in conn.execute(
                "SELECT id, slug, name_en FROM cities WHERE important = 1 ORDER BY name_en"
            )
        ]
        forecasts = conn.execute(
            f"""
            SELECT city_id, date, weather_code, temp_max_c, temp_min_c, precip_mm,
                   precip_probability_pct
            FROM daily_forecast
            WHERE date IN ({",".join("?" * len(date_strs))})
            """,
            date_strs,
        ).fetchall()

    by_city: dict[int, dict[str, dict]] = {}
    for f in forecasts:
        by_city.setdefault(f["city_id"], {})[f["date"]] = dict(f)

    columns = [
        {"key": "today", "label": "Today", "date": date_strs[0]},
        {"key": "tomorrow", "label": "Tomorrow", "date": date_strs[1]},
    ]
    for d in dates[2:]:
        columns.append(
            {
                "key": d.isoformat(),
                "label": weekday_names[d.weekday()],
                "date": d.isoformat(),
            }
        )

    rows = []
    for city in cities:
        cells = {}
        city_fc = by_city.get(city["id"], {})
        for col in columns:
            cells[col["key"]] = _day_cell(city_fc.get(col["date"]))
        rows.append(
            {
                "slug": city["slug"],
                "name_en": city["name_en"],
                "days": cells,
            }
        )

    return {"columns": columns, "rows": rows}


@app.get("/api/cities/{slug}")
async def city_detail(slug: str, request: Request):
    today = datetime.now(TEHRAN).date().isoformat()
    with get_db() as conn:
        city = conn.execute(
            "SELECT * FROM cities WHERE slug = ?", (slug,)
        ).fetchone()
        if not city:
            raise HTTPException(404, "City not found")
        city_d = dict(city)
        current = conn.execute(
            "SELECT * FROM current_weather WHERE city_id = ?", (city_d["id"],)
        ).fetchone()
        daily = [
            dict(r)
            for r in conn.execute(
                """
                SELECT * FROM daily_forecast
                WHERE city_id = ? AND date >= ?
                ORDER BY date
                LIMIT 7
                """,
                (city_d["id"], today),
            )
        ]

    extras = await enrich_city(city_d)
    try:
        hourly_raw = await open_meteo.fetch_hourly(city_d["lat"], city_d["lon"], 24)
    except Exception as exc:  # noqa: BLE001 — city page still useful without hourly
        print(f"hourly fetch failed for {slug}: {exc}")
        hourly_raw = []
    # Day/night for the header icon: first hourly slot is the current hour;
    # fall back to today's sunrise/sunset window (Tehran-local strings).
    is_day = hourly_raw[0].get("is_day") if hourly_raw else None
    if is_day is None and extras.get("sunrise") and extras.get("sunset"):
        now_hm = datetime.now(TEHRAN).strftime("%H:%M")
        is_day = extras["sunrise"][11:16] <= now_hm < extras["sunset"][11:16]
    code = current["weather_code"] if current else None
    return {
        "city": {
            "id": city_d["id"],
            "slug": city_d["slug"],
            "name_en": city_d["name_en"],
            "lat": city_d["lat"],
            "lon": city_d["lon"],
        },
        "current": {
            **(dict(current) if current else {}),
            "label_en": label(code),
            "is_day": is_day,
        }
        if current
        else None,
        "hourly": [
            {
                **h,
                "label_en": label(h.get("weather_code")),
            }
            for h in hourly_raw
        ],
        "daily": [
            {
                **d,
                "label_en": label(d.get("weather_code")),
            }
            for d in daily
        ],
        "extras": {
            **{k: v for k, v in extras.items() if k != "providers_json"},
            # Provider breakdown (city page section 4) is admin-only.
            "providers": loads(extras.get("providers_json"))
            if bool((request.state.account or {}).get("is_admin"))
            else None,
        },
    }


@app.post("/api/sync")
async def trigger_sync():
    return await sync_all_cities()
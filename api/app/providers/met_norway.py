from __future__ import annotations

from collections import Counter
from datetime import datetime
from zoneinfo import ZoneInfo

import httpx

from app.weather_codes import group_from_text

URL = "https://api.met.no/weatherapi/locationforecast/2.0/compact"
TEHRAN = ZoneInfo("Asia/Tehran")
# MET Norway asks every client to identify itself.
USER_AGENT = "Wegent/1.0 (github.com/ArminDashti/Wegent)"


def _symbol(entry: dict) -> str | None:
    data = entry.get("data") or {}
    for window in ("next_1_hours", "next_6_hours", "next_12_hours"):
        block = data.get(window) or {}
        code = (block.get("summary") or {}).get("symbol_code")
        if code:
            return code
    return None


def _precip(entry: dict, moment: datetime) -> float:
    data = entry.get("data") or {}
    one = (data.get("next_1_hours") or {}).get("details") or {}
    if one.get("precipitation_amount") is not None:
        return float(one["precipitation_amount"])
    six = (data.get("next_6_hours") or {}).get("details") or {}
    if six.get("precipitation_amount") is not None and moment.hour % 6 == 0:
        return float(six["precipitation_amount"])
    twelve = (data.get("next_12_hours") or {}).get("details") or {}
    if twelve.get("precipitation_amount") is not None and moment.hour % 12 == 0:
        return float(twelve["precipitation_amount"])
    return 0.0


async def fetch(lat: float, lon: float, member: str | None = None) -> dict:
    parts = {
        "lat": round(float(lat), 4),
        "lon": round(float(lon), 4),
    }
    async with httpx.AsyncClient(timeout=20.0, headers={"User-Agent": USER_AGENT}) as client:
        r = await client.get(URL, params=parts)
        if r.status_code >= 400:
            return {
                "service": "met-norway",
                "member": member or "met-norway",
                "current": None,
                "daily": [],
                "error": f"HTTP {r.status_code}",
            }
        series = ((r.json().get("properties") or {}).get("timeseries")) or []

    if not series:
        return {
            "service": "met-norway",
            "member": member or "met-norway",
            "current": None,
            "daily": [],
            "error": "no timeseries",
        }

    details = ((series[0].get("data") or {}).get("instant") or {}).get("details") or {}
    symbol = _symbol(series[0])
    current = {
        "temp_c": details.get("air_temperature"),
        "feels_like_c": None,
        "humidity": details.get("relative_humidity"),
        "wind_kmh": (details.get("wind_speed") or 0) * 3.6
        if details.get("wind_speed") is not None
        else None,
        "wind_dir": details.get("wind_from_direction"),
        "pressure_hpa": details.get("air_pressure_at_sea_level"),
        "visibility_km": None,
        "uv_index": None,
        "weather_code": None,
        "group": group_from_text(symbol),
        "observed_at": series[0].get("time"),
    }

    by_day: dict[str, dict] = {}
    groups: dict[str, Counter] = {}
    for entry in series:
        raw_time = entry.get("time")
        try:
            moment = datetime.fromisoformat(str(raw_time).replace("Z", "+00:00")).astimezone(TEHRAN)
        except (TypeError, ValueError):
            continue
        date = moment.date().isoformat()
        temp = (((entry.get("data") or {}).get("instant") or {}).get("details") or {}).get(
            "air_temperature"
        )
        bucket = by_day.setdefault(
            date,
            {"date": date, "temp_max_c": None, "temp_min_c": None, "precip_mm": 0.0},
        )
        if temp is not None:
            bucket["temp_max_c"] = temp if bucket["temp_max_c"] is None else max(bucket["temp_max_c"], temp)
            bucket["temp_min_c"] = temp if bucket["temp_min_c"] is None else min(bucket["temp_min_c"], temp)
        bucket["precip_mm"] = round(bucket["precip_mm"] + _precip(entry, moment), 2)
        code = _symbol(entry)
        group = group_from_text(code) if code else None
        if group:
            groups.setdefault(date, Counter())[group] += 1

    daily: list[dict] = []
    for date, bucket in sorted(by_day.items()):
        counter = groups.get(date)
        bucket["group"] = counter.most_common(1)[0][0] if counter else None
        bucket["weather_code"] = None
        daily.append(bucket)

    return {
        "service": "met-norway",
        "member": member or "met-norway",
        "current": current,
        "daily": daily,
        "observed_at": current["observed_at"],
        "error": None,
    }

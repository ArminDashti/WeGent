from __future__ import annotations

from collections import Counter

import httpx

from app.weather_codes import group_from_text

USER_AGENT = "Wegent/1.0 (github.com/ArminDashti/Wegent)"


def _f(value):
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value)
        except ValueError:
            return None
    return None


def _desc(entry: dict) -> str | None:
    blocks = entry.get("weatherDesc") or []
    if blocks and isinstance(blocks, list):
        return (blocks[0] or {}).get("value")
    return None


async def fetch(lat: float, lon: float, member: str | None = None) -> dict:
    url = f"https://wttr.in/{round(float(lat), 4)},{round(float(lon), 4)}"
    async with httpx.AsyncClient(timeout=20.0, headers={"User-Agent": USER_AGENT}) as client:
        r = await client.get(url, params={"format": "j1"})
        if r.status_code >= 400:
            return {
                "service": "wttr",
                "member": member or "wttr",
                "current": None,
                "daily": [],
                "error": f"HTTP {r.status_code}",
            }
        try:
            data = r.json()
        except ValueError:
            return {
                "service": "wttr",
                "member": member or "wttr",
                "current": None,
                "daily": [],
                "error": "invalid json",
            }

    current_blocks = data.get("current_condition") or []
    if not current_blocks:
        return {
            "service": "wttr",
            "member": member or "wttr",
            "current": None,
            "daily": [],
            "error": "no current condition",
        }

    cc = current_blocks[0]
    desc = _desc(cc)
    current = {
        "temp_c": _f(cc.get("temp_C")),
        "feels_like_c": _f(cc.get("FeelsLikeC")),
        "humidity": _f(cc.get("humidity")),
        "wind_kmh": _f(cc.get("windspeedKmph")),
        "wind_dir": _f(cc.get("winddirDegree")),
        "pressure_hpa": _f(cc.get("pressure")),
        "visibility_km": _f(cc.get("visibility")),
        "uv_index": _f(cc.get("uvIndex")),
        "weather_code": None,
        "group": group_from_text(desc),
        "observed_at": None,
    }

    daily: list[dict] = []
    for day in data.get("weather") or []:
        precip = 0.0
        groups: Counter = Counter()
        for hour in day.get("hourly") or []:
            amount = _f(hour.get("precipMM"))
            if amount is not None:
                precip += amount
            group = group_from_text(_desc(hour))
            if group:
                groups[group] += 1
        daily.append(
            {
                "date": day.get("date"),
                "weather_code": None,
                "group": groups.most_common(1)[0][0] if groups else group_from_text(desc),
                "temp_max_c": _f(day.get("maxtempC")),
                "temp_min_c": _f(day.get("mintempC")),
                "precip_mm": round(precip, 2),
            }
        )

    return {
        "service": "wttr",
        "member": member or "wttr",
        "current": current,
        "daily": daily,
        "observed_at": None,
        "error": None,
    }

"""LLM consensus: OpenCode Go model makes the final weather decision.

On each aggregate (seeded-city sync every 15 minutes, and live location
lookups) all normalized provider responses are sent to the model, which
returns one decided current-conditions + daily forecast as JSON. The
decision is then validated against the evidence before it is stored:

* every numeric value is clamped to the range the providers reported for
  that field (and date), so the model can weigh sources but cannot invent
  values outside the evidence;
* weather codes must be real WMO codes and agree with their condition
  family;
* daily dates come from the deterministic consensus — invented dates are
  dropped, missing fields keep the deterministic value.

Any failure (no key, timeout, malformed JSON) disables the step and the
deterministic consensus in ``aggregate`` is used unchanged.
"""

from __future__ import annotations

import json
import math

import httpx

from app.config import settings
from app.weather_codes import CODES, GROUPS, code_for_group, group_from_code

CURRENT_NUMERIC = (
    "temp_c",
    "feels_like_c",
    "humidity",
    "wind_kmh",
    "pressure_hpa",
    "visibility_km",
    "uv_index",
)
DAILY_NUMERIC = (
    "temp_max_c",
    "temp_min_c",
    "precip_mm",
    "precip_probability_pct",
)


def _compact(obj):
    """Drop None values recursively — keeps the prompt (and its cost) small."""
    if isinstance(obj, dict):
        return {k: _compact(v) for k, v in obj.items() if v is not None}
    if isinstance(obj, list):
        return [_compact(v) for v in obj]
    return obj


def _num(value) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def build_payload(results: list[dict], current: dict, daily: list[dict], lat: float, lon: float) -> dict:
    providers = []
    for row in results:
        entry = {
            "member": row.get("member"),
            "service": row.get("service"),
            "observed_at": row.get("observed_at"),
            "error": row.get("error"),
            "current": row.get("current"),
            "daily": row.get("daily"),
        }
        if row.get("reference"):
            entry["reference"] = True
        providers.append(_compact(entry))
    return {
        "location": {"lat": lat, "lon": lon},
        # Deterministic trimmed-mean consensus: a reference point, not the answer.
        "deterministic_consensus": {"current": _compact(current), "daily": _compact(daily)},
        "provider_responses": providers,
    }


def _system_prompt() -> str:
    codes = ", ".join(str(c) for c in sorted(CODES))
    return (
        "You are the final weather-consensus engine for Wegent. You receive "
        "normalized current conditions and 7-day daily forecasts from several "
        "weather providers (error = that provider failed; reference = stale "
        "reanalysis, discount it), plus a deterministic trimmed-mean consensus "
        "as a reference point.\n"
        "Decide the single best final forecast: weigh provider reliability and "
        "agreement, discount outliers and stale observations.\n"
        "Rules:\n"
        "- Every numeric value must lie within the range the providers reported "
        "for that field (and, for daily rows, that date). Do not invent values "
        "outside the evidence.\n"
        "- temp_min_c <= temp_max_c for every day; precip_mm >= 0; "
        "precip_probability_pct and humidity within 0-100; wind_dir within 0-360.\n"
        "- weather_code must be one of these WMO codes: "
        f"{codes}. group must be its family, one of: {', '.join(GROUPS)}.\n"
        "- Use only dates present in the provider daily responses.\n"
        'Return ONLY a JSON object (no markdown, no commentary) of this shape:\n'
        '{"current": {"temp_c": number, "feels_like_c": number, "humidity": number, '
        '"wind_kmh": number, "wind_dir": number, "pressure_hpa": number, '
        '"visibility_km": number, "uv_index": number, "weather_code": int, '
        '"group": string}, '
        '"daily": [{"date": "YYYY-MM-DD", "temp_max_c": number, '
        '"temp_min_c": number, "precip_mm": number, '
        '"precip_probability_pct": number or null, "weather_code": int, '
        '"group": string}], '
        '"confidence": "high"|"medium"|"low", '
        '"reasoning": "one or two sentences on how you weighed disagreeing providers"}'
    )


def parse_decision(content: str) -> dict:
    """Parse the model's reply JSON, tolerating markdown fences around it."""
    text = (content or "").strip()
    if text.startswith("```"):
        text = text.strip("`").strip()
        if text.lower().startswith("json"):
            text = text[4:].strip()
    try:
        data = json.loads(text)
    except (TypeError, json.JSONDecodeError):
        start, end = text.find("{"), text.rfind("}")
        if start < 0 or end <= start:
            raise ValueError("LLM reply is not JSON") from None
        data = json.loads(text[start : end + 1])
    if not isinstance(data, dict):
        raise ValueError("LLM decision must be a JSON object")
    return data


async def fetch_decision(results: list[dict], current: dict, daily: list[dict], lat: float, lon: float) -> dict:
    """Ask the OpenCode Go model for the final decision (OpenAI-compatible API)."""
    payload = build_payload(results, current, daily, lat, lon)
    body = {
        "model": settings.opencode_model,
        "messages": [
            {"role": "system", "content": _system_prompt()},
            {"role": "user", "content": json.dumps(payload, ensure_ascii=False, separators=(",", ":"))},
        ],
        "temperature": 0,
        # Verified live against DeepSeek V4.1 Flash: with reasoning on, the
        # model spent the whole token budget thinking (empty content,
        # finish_reason=length) and took >60s. reasoning_effort=none
        # returns the JSON decision directly in a few seconds.
        "reasoning_effort": "none",
        "max_tokens": 8192,
        "response_format": {"type": "json_object"},
    }
    headers = {
        "Authorization": f"Bearer {settings.opencode_api_key}",
        "Content-Type": "application/json",
        "User-Agent": "Wegent/1.0",
        # Stable per-location session id (routing/prompt-cache hint per Go docs).
        "x-opencode-session": f"wegent-{lat:.2f}-{lon:.2f}",
    }
    url = f"{settings.opencode_base_url.rstrip('/')}/chat/completions"
    async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
        r = await client.post(url, json=body, headers=headers)
        r.raise_for_status()
        data = r.json()
    content = (((data.get("choices") or [{}])[0].get("message") or {}).get("content")) or ""
    return parse_decision(content)


def _ranges_from(results: list[dict], deterministic: dict | list, key: str, date: str | None = None):
    """Min/max a field across usable (non-error, non-reference) providers."""
    values: list[float] = []
    rows = [deterministic] if isinstance(deterministic, dict) else list(deterministic)
    for value in (_num(row.get(key)) for row in rows):
        if value is not None:
            values.append(value)
    for result in results:
        if result.get("error") or result.get("reference"):
            continue
        if date is None:
            candidates = [result.get("current") or {}]
        else:
            candidates = [d for d in result.get("daily") or [] if d.get("date") == date]
        for row in candidates:
            value = _num(row.get(key))
            if value is not None:
                values.append(value)
    if not values:
        return None, None
    return min(values), max(values)


def _decided_number(model_value, fallback, lo, hi) -> float | None:
    value = _num(model_value)
    if value is None:
        return fallback
    if lo is not None and value < lo:
        value = lo
    if hi is not None and value > hi:
        value = hi
    return round(value, 1)


def _resolve_code_group(model_code, model_group, fallback_code, fallback_group):
    """Model's code/family win when valid and consistent; else deterministic."""
    code = None
    if isinstance(model_code, (int, float)) and not isinstance(model_code, bool):
        if int(model_code) in CODES:
            code = int(model_code)
    group = group_from_code(code) if code is not None else None
    if group is None and model_group in GROUPS:
        group = model_group
    if group is None:
        return fallback_code, fallback_group
    if code is None or group_from_code(code) != group:
        if group_from_code(fallback_code) == group:
            code = fallback_code
        else:
            code = code_for_group(group)
    return code, group


def apply_decision(decision: dict, results: list[dict], current: dict, daily: list[dict]):
    """Validate the LLM decision against provider evidence.

    Returns ``(current, daily, meta)`` with the model's decided values
    clamped to the reported ranges, or ``None`` if the decision carries no
    usable current conditions.
    """
    model_current = decision.get("current") if isinstance(decision.get("current"), dict) else {}
    if not model_current:
        return None

    decided: dict = {}
    for field in CURRENT_NUMERIC:
        lo, hi = _ranges_from(results, current, field)
        decided[field] = _decided_number(model_current.get(field), current.get(field), lo, hi)
    wind_dir = _num(model_current.get("wind_dir"))
    decided["wind_dir"] = (
        round(wind_dir % 360, 1) if wind_dir is not None else current.get("wind_dir")
    )
    code, group = _resolve_code_group(
        model_current.get("weather_code"),
        model_current.get("group"),
        current.get("weather_code"),
        current.get("group"),
    )
    decided["weather_code"], decided["group"] = code, group
    decided_current = {**current, **decided}
    if decided_current.get("temp_c") is None:
        return None

    model_daily = {
        row.get("date"): row
        for row in decision.get("daily") or []
        if isinstance(row, dict) and row.get("date")
    }
    decided_daily: list[dict] = []
    for det_row in daily:
        date = det_row.get("date")
        model_row = model_daily.get(date) or {}
        row = dict(det_row)
        for field in DAILY_NUMERIC:
            lo, hi = _ranges_from(results, [det_row], field, date=date)
            value = _decided_number(model_row.get(field), det_row.get(field), lo, hi)
            if field == "precip_mm" and value is not None:
                value = max(0.0, value)
            row[field] = value
        if row.get("precip_probability_pct") is not None:
            row["precip_probability_pct"] = int(
                round(min(100.0, max(0.0, row["precip_probability_pct"])))
            )
        if (
            row.get("temp_min_c") is not None
            and row.get("temp_max_c") is not None
            and row["temp_min_c"] > row["temp_max_c"]
        ):
            row["temp_min_c"], row["temp_max_c"] = row["temp_max_c"], row["temp_min_c"]
        code, group = _resolve_code_group(
            model_row.get("weather_code"),
            model_row.get("group"),
            det_row.get("weather_code"),
            det_row.get("group"),
        )
        row["weather_code"], row["group"] = code, group
        decided_daily.append(row)

    confidence = decision.get("confidence")
    meta = {
        "confidence": confidence if confidence in ("high", "medium", "low") else None,
        "reasoning": (str(decision.get("reasoning"))[:500] or None) if decision.get("reasoning") else None,
    }
    return decided_current, decided_daily, meta

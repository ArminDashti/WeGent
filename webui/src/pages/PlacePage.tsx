import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Clock,
  Droplets,
  Eye,
  Gauge,
  Leaf,
  Loader2,
  MapPin,
  Sparkles,
  SunMedium,
  Sunrise,
  Sunset,
  Thermometer,
  Wind,
} from "lucide-react";
import { toast } from "sonner";
import { PrecipChance } from "@/components/PrecipChance";
import { WeatherBackdrop } from "@/components/WeatherBackdrop";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, REFRESH_INTERVAL_MS, type LocationWeather } from "@/lib/api";
import { aqiLabel, range, temp } from "@/lib/format";
import { weatherGlyph } from "@/lib/weatherIcon";
import {
  isPlaceSaved,
  removeSavedPlace,
  upsertSavedPlace,
  type SavedPlace,
} from "@/lib/places";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: LocationWeather };

/** Weather for a searched place anywhere in Iran (`/location?lat&lon&name`). */
export function PlacePage() {
  const [params] = useSearchParams();
  const lat = Number(params.get("lat"));
  const lon = Number(params.get("lon"));
  const nameParam = params.get("name");
  const admin1Param = params.get("admin1");
  const countryParam = params.get("country");
  const valid = Number.isFinite(lat) && Number.isFinite(lon);

  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [saved, setSaved] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    if (valid) setSaved(isPlaceSaved({ lat, lon }));
  }, [valid, lat, lon]);

  const load = useCallback(
    async (silent = false) => {
      if (!valid) return;
      const id = ++requestId.current;
      if (!silent) setState({ status: "loading" });
      try {
        const data = await api.location(lat, lon);
        if (id !== requestId.current) return;
        setState({ status: "ready", data });
      } catch (e) {
        if (id !== requestId.current) return;
        console.error(e);
        if (silent) return;
        toast.error("Failed to load this place");
        setState({
          status: "error",
          message: e instanceof Error ? e.message : "Failed to load place",
        });
      }
    },
    [valid, lat, lon],
  );

  useEffect(() => {
    if (!valid) {
      setState({ status: "error", message: "Missing or invalid coordinates for this place." });
      return;
    }
    void load();
    const id = setInterval(() => void load(true), REFRESH_INTERVAL_MS);
    return () => {
      clearInterval(id);
      requestId.current += 1;
    };
  }, [load, valid]);

  const toggleSaved = (place: SavedPlace) => {
    if (saved) {
      removeSavedPlace(place);
      setSaved(false);
      toast.success(`${place.name} removed from saved places`);
    } else {
      upsertSavedPlace(place);
      setSaved(true);
      toast.success(`${place.name} saved in this browser`);
    }
  };

  if (state.status === "loading") {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-4 p-4 sm:p-6" aria-busy="true" aria-live="polite">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-36 rounded-lg" />
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 size={16} className="animate-spin text-[var(--wx-rain)]" aria-hidden />
          Loading place…
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="mx-auto w-full max-w-4xl p-4 sm:p-6">
        <BackLink />
        <Card role="alert" className="mt-4 p-5">
          <h1 className="text-lg font-semibold">Could not load this place</h1>
          <p className="mt-1 text-sm text-muted-foreground">{state.message}</p>
          <Button type="button" variant="outline" className="mt-4" onClick={() => void load()}>
            Retry
          </Button>
        </Card>
      </div>
    );
  }

  const { location, current, sun, air_quality: airQuality, hourly, daily, highlights, summary } = state.data;
  const place: SavedPlace = {
    // The URL name wins: the API falls back to the nearest tracked city,
    // which would mislabel a searched place (e.g. Kish → Bandar Abbas).
    name: nameParam ?? location.name ?? "Unknown place",
    admin1: location.admin1 ?? admin1Param,
    country: location.country ?? countryParam ?? "Iran",
    lat: location.lat,
    lon: location.lon,
    savedAt: Date.now(),
  };
  const { Icon: CurrentWeather, className: wxColor } = weatherGlyph(current?.weather_code);
  const nearest = location.nearest_city;

  const metrics = [
    {
      icon: Droplets,
      iconClass: "text-[var(--wx-humidity)]",
      label: "Humidity",
      value: current?.humidity != null ? `${Math.round(current.humidity)}%` : "—",
    },
    {
      icon: Wind,
      iconClass: "text-[var(--wx-wind)]",
      label: "Wind",
      value:
        current?.wind_kmh != null
          ? `${Math.round(current.wind_kmh)} km/h${current.wind_compass ? ` ${current.wind_compass}` : ""}`
          : "—",
    },
    {
      icon: SunMedium,
      iconClass: "text-[var(--wx-uv)]",
      label: "UV index",
      value:
        current?.uv_index != null
          ? `${Math.round(current.uv_index)}${current.uv_label ? ` · ${current.uv_label}` : ""}`
          : "—",
    },
    {
      icon: Leaf,
      iconClass: "text-[var(--wx-aqi)]",
      label: "Air quality",
      value:
        airQuality?.aqi != null
          ? `${Math.round(airQuality.aqi)} · ${airQuality.category ?? aqiLabel(airQuality.aqi)}`
          : "—",
    },
    {
      icon: Sunrise,
      iconClass: "text-[var(--wx-sunrise)]",
      label: "Sunrise",
      value: sun.sunrise ? sun.sunrise.slice(11, 16) : "—",
    },
    {
      icon: Sunset,
      iconClass: "text-[var(--wx-sunset)]",
      label: "Sunset",
      value: sun.sunset ? sun.sunset.slice(11, 16) : "—",
    },
  ];

  return (
    <motion.div
      className="mx-auto w-full max-w-4xl p-4 sm:p-6"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", bounce: 0, duration: 0.4 }}
    >
      <BackLink />

      <Card className="relative mt-3 mb-4 gap-0 overflow-hidden p-4 sm:p-5">
        <WeatherBackdrop
          code={current?.weather_code}
          isDay={current?.is_day}
          tempC={current?.temp_c}
          windKmh={current?.wind_kmh}
          aqi={airQuality?.aqi}
        />
        <div className="relative flex flex-col gap-4">
          <div className="flex flex-wrap items-start">
            <motion.div
              className="max-w-full min-w-0 rounded-xl border border-border bg-popover px-4 py-3 shadow-sm"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ type: "spring", bounce: 0, duration: 0.45 }}
            >
              <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                <MapPin size={22} aria-hidden className="shrink-0 text-[var(--wx-rain)]" />
                <span className="truncate">{place.name}</span>
              </h1>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {[place.admin1, place.country].filter(Boolean).join(" · ") || "Iran"}
                <span className="tabular-nums">
                  {" "}· {place.lat.toFixed(2)}°, {place.lon.toFixed(2)}°
                </span>
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 h-9"
                onClick={() => toggleSaved(place)}
                aria-pressed={saved}
              >
                {saved ? (
                  <>
                    <BookmarkCheck size={15} aria-hidden className="text-[var(--success)]" />
                    Saved in this browser
                  </>
                ) : (
                  <>
                    <Bookmark size={15} aria-hidden className="text-[var(--wx-partly)]" />
                    Save this place
                  </>
                )}
              </Button>
            </motion.div>
            {current ? (
              <motion.div
                className="relative z-10 -mt-5 ml-8 flex max-w-[calc(100%-2rem)] min-w-0 flex-wrap items-end gap-4 rounded-xl border border-border bg-popover px-4 py-3 shadow-md sm:-ml-6 sm:mt-10 sm:max-w-none"
                initial={{ opacity: 0, x: 16, y: 8 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                transition={{ type: "spring", bounce: 0.25, duration: 0.5, delay: 0.08 }}
                whileHover={{ y: -2 }}
              >
                <div className="flex items-center gap-3">
                  <CurrentWeather size={40} aria-hidden className={`${wxColor} wx-hero-icon`} />
                  <div className="text-5xl font-semibold tracking-tight tabular-nums">{temp(current.temp_c)}</div>
                </div>
                <div className="pb-1">
                  <div className="text-sm font-medium">{current.label_en}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <Thermometer size={12} aria-hidden className="text-[var(--wx-temp)]" />
                    Feels like {temp(current.feels_like_c)}
                  </div>
                  {daily[0]?.precip_probability_pct != null ? (
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <PrecipChance
                        pct={daily[0].precip_probability_pct}
                        code={daily[0].weather_code}
                      />
                      <span>chance of precipitation today</span>
                    </div>
                  ) : null}
                </div>
              </motion.div>
            ) : (
              <motion.p
                className="ml-4 rounded-xl border border-border bg-popover px-4 py-3 text-sm text-muted-foreground shadow-sm"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ type: "spring", bounce: 0, duration: 0.45, delay: 0.08 }}
              >
                No current observation
              </motion.p>
            )}
          </div>
        </div>
      </Card>

      {summary ? (
        <p className="mb-4 rounded-xl border border-border bg-card px-4 py-3 text-sm">
          {summary}
        </p>
      ) : null}

      {highlights.length ? (
        <ul className="mb-4 space-y-1.5" aria-label="Highlights">
          {highlights.map((note) => (
            <li
              key={note}
              className="flex items-start gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm text-muted-foreground"
            >
              <Sparkles size={14} aria-hidden className="mt-0.5 shrink-0 text-[var(--warning)]" />
              {note}
            </li>
          ))}
        </ul>
      ) : null}

      <section aria-label="Current metrics" className="mb-4 overflow-hidden rounded-xl border border-border bg-card">
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {metrics.map((m, i) => (
            <li
              key={m.label}
              className={
                "border-border px-3 py-2.5 " +
                (i % 2 === 1 ? "border-l " : "") +
                "sm:border-l sm:[&:nth-child(3n+1)]:border-l-0 lg:[&:nth-child(3n+1)]:border-l lg:[&:nth-child(6n+1)]:border-l-0"
              }
            >
              <div className="flex items-center gap-1 text-[11px] leading-tight text-muted-foreground">
                <m.icon size={12} aria-hidden className={m.iconClass} />
                {m.label}
              </div>
              <div className="mt-0.5 text-sm font-semibold tabular-nums">{m.value}</div>
            </li>
          ))}
        </ul>
      </section>

      {hourly.length ? (
        <section className="mb-4 rounded-xl border border-border bg-card p-4" aria-label="Next hours">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Clock size={16} aria-hidden className="text-[var(--wx-partly)]" />
            Next hours
          </h2>
          <div className="scrollbar-thin flex gap-2 overflow-x-auto pb-1">
            {hourly.map((h) => {
              const { Icon: HourWeather, className: hourColor } = weatherGlyph(h.weather_code, h.is_day);
              return (
                <div key={h.time} className="flex w-14 shrink-0 flex-col items-center gap-1 px-1 py-1.5 text-center text-xs">
                  <span className="text-muted-foreground">{h.time.slice(11, 16)}</span>
                  <HourWeather size={16} aria-hidden className={hourColor} />
                  <span className="font-semibold tabular-nums">{temp(h.temp_c)}</span>
                  <PrecipChance pct={h.precip_probability_pct} code={h.weather_code} className="text-[10px] text-muted-foreground" />
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {daily.length ? (
        <section className="mb-4 rounded-xl border border-border bg-card p-4" aria-label="Daily forecast">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Gauge size={16} aria-hidden className="text-[var(--wx-temp)]" />
            7-day forecast
          </h2>
          <div className="divide-y divide-border">
            {daily.map((d) => {
              const { Icon: DayWeather, className: dayColor } = weatherGlyph(d.weather_code);
              return (
                <div key={d.date} className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
                  <span className="w-24 shrink-0 text-muted-foreground">{d.date}</span>
                  <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 font-medium tabular-nums">
                    <DayWeather size={14} aria-hidden className={dayColor} />
                    {range(d.temp_max_c, d.temp_min_c)}
                  </span>
                  <PrecipChance
                    pct={d.precip_probability_pct}
                    code={d.weather_code}
                    className="w-12 shrink-0 text-xs text-muted-foreground"
                  />
                  <span className="truncate text-xs text-muted-foreground">{d.label_en}</span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {nearest ? (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <Eye size={14} aria-hidden className="text-[var(--wx-vis)]" />
          Nearest tracked city:
          <Link to={`/cities/${nearest.slug}`} className="font-medium text-[var(--link)] hover:underline">
            {nearest.name_en}
          </Link>
          <span className="tabular-nums">({nearest.distance_km} km away)</span>
        </p>
      ) : null}
    </motion.div>
  );
}

function BackLink() {
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-[var(--fg)]"
    >
      <ArrowLeft size={15} aria-hidden />
      Back to dashboard
    </Link>
  );
}

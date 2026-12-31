import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { motion } from "motion/react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { LucideIcon } from "lucide-react";
import {
  ChartArea,
  Clock,
  Droplets,
  Eye,
  Gauge,
  Layers,
  Leaf,
  Loader2,
  SunMedium,
  Sunrise,
  Sunset,
  Thermometer,
  ThermometerSun,
  Wind,
} from "lucide-react";
import { toast } from "sonner";
import { PrecipChance } from "../components/PrecipChance";
import { WeatherBackdrop } from "../components/WeatherBackdrop";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Skeleton } from "../components/ui/skeleton";
import { api, REFRESH_INTERVAL_MS, type CityDetail } from "../lib/api";
import { aqiLabel, range, temp } from "../lib/format";
import { weatherGlyph } from "../lib/weatherIcon";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: CityDetail };

export function CityPage() {
  const { slug } = useParams();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  // Section 4 (Answer consensus / provider breakdown) is admin-only.
  const [isAdmin, setIsAdmin] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    let alive = true;
    api
      .usage()
      .then((res) => {
        if (alive) setIsAdmin(res.account.is_admin === true);
      })
      .catch(() => {
        // Guest/unknown account: keep the admin section hidden.
      });
    return () => {
      alive = false;
    };
  }, []);

  const load = useCallback(async (citySlug: string, silent = false) => {
    const id = ++requestId.current;
    if (!silent) setState({ status: "loading" });
    try {
      const res = await api.city(citySlug);
      if (id !== requestId.current) return;
      setState({ status: "ready", data: res });
    } catch (e) {
      if (id !== requestId.current) return;
      console.error(e);
      if (silent) return; // keep showing the last good data
      const message = e instanceof Error ? e.message : "Failed to load city";
      toast.error("Failed to load city");
      setState({ status: "error", message });
    }
  }, []);

  useEffect(() => {
    if (!slug) return;
    void load(slug);
    const id = setInterval(() => void load(slug, true), REFRESH_INTERVAL_MS);
    return () => {
      clearInterval(id);
      requestId.current += 1;
    };
  }, [slug, load]);

  const chartData = useMemo(
    () =>
      (state.status === "ready" ? state.data.daily : []).map((d) => ({
        date: d.date.slice(5),
        max: d.temp_max_c,
        min: d.temp_min_c,
      })),
    [state],
  );

  const hourlyChart = useMemo(
    () =>
      (state.status === "ready" ? state.data.hourly : []).map((h) => ({
        hour: h.time.slice(11, 16),
        temp: h.temp_c,
        feelsLike: h.feels_like_c,
        uv: h.uv_index,
        aqi: h.aqi,
        precipChance: h.precip_probability_pct ?? null,
        isDay: h.is_day,
        weatherCode: h.weather_code,
      })),
    [state],
  );

  if (state.status === "loading") {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-4 p-4 sm:p-6" aria-busy="true" aria-live="polite">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-28 rounded-lg border border-border bg-card" />
        <Skeleton className="h-16 rounded-lg border border-border bg-card" />
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 size={16} className="animate-spin text-[var(--wx-rain)]" aria-hidden />
          Loading city…
        </p>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="mx-auto w-full max-w-6xl p-4 sm:p-6">
        <Card role="alert" className="p-5">
          <h1 className="text-lg font-semibold">Could not load this city</h1>
          <p className="mt-1 text-sm text-muted-foreground">{state.message}</p>
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            onClick={() => slug && void load(slug)}
          >
            Retry
          </Button>
        </Card>
      </div>
    );
  }

  const { city, current, hourly, daily, extras } = state.data;
  const providers = extras.providers;
  const members = providers?.members ?? {};
  const memberNames = Object.keys(members);
  const sourcesOk = new Set(providers?.sources_ok ?? []);
  const tempSpread = providers?.agreement?.temp_c;
  const { Icon: CurrentWeather, className: wxColor } = weatherGlyph(
    current?.weather_code,
    current?.is_day,
  );

  const metrics: { icon: LucideIcon; iconClass: string; label: string; value: string }[] = [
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
      value: current?.wind_kmh != null ? `${Math.round(current.wind_kmh)} km/h` : "—",
    },
    {
      icon: Leaf,
      iconClass: "text-[var(--wx-aqi)]",
      label: "Air quality",
      value: extras.aqi != null ? String(Math.round(extras.aqi)) : "—",
    },
    {
      icon: SunMedium,
      iconClass: "text-[var(--wx-uv)]",
      label: "UV index",
      value: extras.uv_index != null ? String(Math.round(extras.uv_index)) : "—",
    },
    {
      icon: Eye,
      iconClass: "text-[var(--wx-vis)]",
      label: "Visibility",
      value: extras.visibility_km != null ? `${extras.visibility_km.toFixed(1)} km` : "—",
    },
    {
      icon: Gauge,
      iconClass: "text-[var(--wx-pressure)]",
      label: "Pressure",
      value: extras.pressure_hpa != null ? `${Math.round(extras.pressure_hpa)} hPa` : "—",
    },
    {
      icon: Sunrise,
      iconClass: "text-[var(--wx-sunrise)]",
      label: "Sunrise",
      value: extras.sunrise ? extras.sunrise.slice(11, 16) : "—",
    },
    {
      icon: Sunset,
      iconClass: "text-[var(--wx-sunset)]",
      label: "Sunset",
      value: extras.sunset ? extras.sunset.slice(11, 16) : "—",
    },
  ];

  return (
    <motion.div
      className="mx-auto w-full max-w-6xl p-4 sm:p-6"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", bounce: 0, duration: 0.4 }}
    >
      <Card className="relative mb-3 overflow-hidden rounded-lg">
        <WeatherBackdrop
          code={current?.weather_code}
          isDay={current?.is_day}
          tempC={current?.temp_c}
          windKmh={current?.wind_kmh}
          aqi={extras.aqi}
          visibilityKm={extras.visibility_km}
        />
        <div className="relative flex flex-col gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-start">
            <motion.div
              className="max-w-full min-w-0 rounded-lg border border-border bg-card px-4 py-3 shadow-sm"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ type: "spring", bounce: 0, duration: 0.45 }}
            >
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{city.name_en}</h1>
              {city.name_fa ? (
                <p className="fa mt-0.5 text-base text-muted-foreground" dir="rtl">
                  {city.name_fa}
                </p>
              ) : null}
            </motion.div>
            {current ? (
              <motion.div
                className="relative z-10 -mt-5 ml-8 flex max-w-[calc(100%-2rem)] min-w-0 flex-wrap items-end gap-4 rounded-lg border border-border bg-card px-4 py-3 shadow-md sm:-ml-6 sm:mt-10 sm:max-w-none"
                initial={{ opacity: 0, x: 16, y: 8 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                transition={{ type: "spring", bounce: 0.25, duration: 0.5, delay: 0.08 }}
                whileHover={{ y: -2 }}
              >
                <div className="flex items-center gap-3">
                  <CurrentWeather size={40} aria-hidden className={`${wxColor} wx-hero-icon`} />
                  <div className="text-5xl font-semibold tabular-nums tracking-tight">
                    {temp(current.temp_c)}
                  </div>
                </div>
                <div className="pb-1">
                  <div className="text-sm font-medium">{current.label_en}</div>
                  {current.label_fa ? (
                    <div className="fa text-sm text-muted-foreground" dir="rtl">
                      {current.label_fa}
                    </div>
                  ) : null}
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
                className="ml-4 rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground shadow-sm"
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

      <Card className="mb-6 overflow-hidden">
        <ul className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4 lg:grid-cols-8" aria-label="Current metrics">
          {metrics.map((m) => (
            <MetricCell key={m.label} {...m} />
          ))}
        </ul>
      </Card>

      <Card className="mb-6 p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <Clock size={16} aria-hidden className="text-[var(--wx-partly)]" />
          Next 24 hours
        </h2>
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={hourlyChart}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="hour" stroke="var(--fg-muted)" fontSize={11} interval={2} />
              <YAxis stroke="var(--fg-muted)" fontSize={12} unit="°" width={36} />
              <Tooltip content={<HourlyTooltip />} />
              <Area
                type="monotone"
                dataKey="temp"
                stroke="var(--primary)"
                fill="var(--primary)"
                fillOpacity={0.2}
                name="Temp"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="scrollbar-thin mt-3 flex gap-2 overflow-x-auto pb-1">
          {hourly.map((h) => {
            const { Icon: HourWeather, className: hourColor } = weatherGlyph(h.weather_code, h.is_day);
            return (
              <div
                key={h.time}
                className="flex w-14 shrink-0 flex-col items-center gap-1 px-1 py-1.5 text-center text-xs"
              >
                <span className="text-muted-foreground">{h.time.slice(11, 16)}</span>
                <HourWeather size={16} aria-hidden className={hourColor} />
                <span className="tabular-nums font-semibold">{temp(h.temp_c)}</span>
                <PrecipChance pct={h.precip_probability_pct} code={h.weather_code} className="text-[10px] text-muted-foreground" />
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="mb-6 p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <ChartArea size={16} aria-hidden className="text-[var(--wx-temp)]" />
          7-day temperatures
        </h2>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="date" stroke="var(--fg-muted)" fontSize={12} />
              <YAxis stroke="var(--fg-muted)" fontSize={12} unit="°" />
              <Tooltip
                contentStyle={{
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  color: "var(--fg)",
                }}
                labelStyle={{ color: "var(--fg)" }}
                itemStyle={{ color: "var(--fg)" }}
              />
              <Area
                type="monotone"
                dataKey="max"
                stroke="var(--primary)"
                fill="var(--primary)"
                fillOpacity={0.2}
                name="Max"
              />
              <Area
                type="monotone"
                dataKey="min"
                stroke="var(--badge)"
                fill="var(--badge)"
                fillOpacity={0.15}
                name="Min"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-4 divide-y divide-border">
          {daily.map((d) => {
            const { Icon: DayWeather, className: dayColor } = weatherGlyph(d.weather_code);
            return (
              <div
                key={d.date}
                className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0"
              >
                <span className="w-24 shrink-0 text-muted-foreground">{d.date}</span>
                <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 tabular-nums font-medium">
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
      </Card>

      {isAdmin ? (
        <Card className="px-4 py-3">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
            <Layers size={14} aria-hidden className="text-[var(--wx-vis)]" />
            Answer consensus
            <Badge variant="outline">
              {sourcesOk.size} free APIs · trimmed mean, conditions by majority
            </Badge>
          </div>
          {memberNames.length ? (
            <>
              <div className="grid grid-cols-2 gap-x-5 gap-y-1 text-xs sm:grid-cols-3 lg:grid-cols-4">
                {memberNames.map((key) => {
                  const member = members[key];
                  const ok = sourcesOk.has(key);
                  const value = ok
                    ? temp(member.current?.temp_c ?? null)
                    : member.error
                      ? member.error
                      : "stale";
                  return (
                    <div
                      key={key}
                      className="flex items-baseline justify-between gap-2 border-b border-border/60 py-1"
                    >
                      <span className="truncate text-muted-foreground" title={key}>
                        {PROVIDER_LABELS[key] ?? key}
                      </span>
                      <span
                        className={
                          ok ? "shrink-0 tabular-nums text-[var(--success)]" : "shrink-0 text-muted-foreground"
                        }
                        title={member.error ?? undefined}
                      >
                        {value}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                {tempSpread?.spread != null && tempSpread.sources ? (
                  <span>
                    Temperature spread ±{Math.round(tempSpread.spread)}° across {tempSpread.sources} services
                  </span>
                ) : null}
                {providers?.generated_at ? (
                  <span>Updated {providers.generated_at.slice(11, 16)} UTC</span>
                ) : null}
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">Provider breakdown appears after the next sync.</p>
          )}
        </Card>
      ) : null}
    </motion.div>
  );
}

const PROVIDER_LABELS: Record<string, string> = {
  "open-meteo": "Open-Meteo",
  "open-meteo-ecmwf": "Open-Meteo ECMWF",
  "open-meteo-gfs": "Open-Meteo GFS",
  "open-meteo-icon": "Open-Meteo ICON",
  openweathermap: "OpenWeatherMap",
  tomorrow: "Tomorrow.io",
  visualcrossing: "Visual Crossing",
  "met-norway": "MET Norway",
  "7timer": "7Timer!",
  wttr: "wttr.in",
  "nasa-power": "NASA POWER",
};

type HourlyPoint = {
  temp?: number | null;
  feelsLike?: number | null;
  uv?: number | null;
  aqi?: number | null;
  precipChance?: number | null;
  isDay?: boolean | null;
  weatherCode?: number | null;
};

/** "Next 24 hours" hover card: time, temperature, feels-like, UV, air quality. */
function HourlyTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { payload?: HourlyPoint }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload ?? {};
  const { Icon: WxIcon, className: wxColor } = weatherGlyph(p.weatherCode, p.isDay);
  const rows: { icon: LucideIcon; iconClass: string; label: string; value: string }[] = [
    {
      icon: Thermometer,
      iconClass: "text-[var(--wx-temp)]",
      label: "Temperature",
      value: temp(p.temp),
    },
    {
      icon: ThermometerSun,
      iconClass: "text-[var(--wx-temp)]",
      label: "Feels like",
      value: temp(p.feelsLike),
    },
    {
      icon: SunMedium,
      iconClass: "text-[var(--wx-uv)]",
      label: "UV index",
      value: p.uv != null ? String(Math.round(p.uv)) : "—",
    },
    {
      icon: Leaf,
      iconClass: "text-[var(--wx-aqi)]",
      label: "Air quality",
      value: p.aqi != null ? `${Math.round(p.aqi)} · ${aqiLabel(p.aqi)}` : "—",
    },
    {
      icon: Droplets,
      iconClass: "text-[var(--wx-rain)]",
      label: "Rain / snow chance",
      value: p.precipChance != null ? `${Math.round(p.precipChance)}%` : "—",
    },
  ];
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-popover-foreground shadow-lg">
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold">
        <WxIcon size={14} aria-hidden className={wxColor} />
        {label}
      </div>
      <dl className="space-y-1 text-xs">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4">
            <dt className="flex items-center gap-1 text-muted-foreground">
              <r.icon size={12} aria-hidden className={r.iconClass} />
              {r.label}
            </dt>
            <dd className="font-medium tabular-nums">{r.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function MetricCell({
  icon: Icon,
  iconClass,
  label,
  value,
}: {
  icon: LucideIcon;
  iconClass: string;
  label: string;
  value: string;
}) {
  return (
    <li className="bg-card px-3 py-2.5">
      <div className="flex items-center gap-1 text-[11px] leading-tight text-muted-foreground">
        <Icon size={12} aria-hidden className={iconClass} />
        {label}
      </div>
      <div className="mt-0.5 text-sm font-semibold tabular-nums">{value}</div>
    </li>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Droplets,
  Flame,
  Loader2,
  MapPin,
  Monitor,
  Moon,
  Scan,
  Search,
  Snowflake,
  Sun,
  Wind,
  X,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import clsx from "clsx";
import { toast } from "sonner";
import { IranMap } from "../components/IranMap";
import { api, REFRESH_INTERVAL_MS, type CitySummary } from "../lib/api";
import { temp } from "../lib/format";
import { TEMP_GRADIENT, TEMP_MAX, TEMP_MIN, tempColor } from "../lib/tempColor";
import { useTheme, type ResolvedTheme, type ThemePreference } from "../lib/theme";
import { weatherGlyph } from "../lib/weatherIcon";

const glass =
  "border border-white/10 bg-[#121214]/80 shadow-[0_16px_40px_rgba(0,0,0,0.5)] backdrop-blur-xl";

const MAP_THEME_STORAGE_KEY = "weatheragent-map-theme";

function getStoredMapTheme(): ThemePreference {
  try {
    const value = localStorage.getItem(MAP_THEME_STORAGE_KEY);
    if (value === "dark" || value === "light" || value === "system") return value;
  } catch {
    // Storage unavailable (private mode, sandbox) — fall through to system.
  }
  return "system";
}

const MAP_THEME_OPTIONS: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: "system", label: "System", icon: Monitor },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "light", label: "Light", icon: Sun },
];

/** Independent of the app theme: "system" follows it, light/dark pin the map tiles. */
function MapThemeToggle({
  value,
  onChange,
}: {
  value: ThemePreference;
  onChange: (preference: ThemePreference) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Map theme"
      className="flex gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-1 shadow-lg"
    >
      {MAP_THEME_OPTIONS.map(({ value: option, label, icon: Icon }) => {
        const active = value === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            aria-label={`${label} map`}
            title={`${label} map`}
            onClick={() => onChange(option)}
            className={clsx(
              "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors duration-150",
              active
                ? "bg-[var(--bg-selected)] text-[var(--fg)]"
                : "text-[var(--fg-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg)]",
            )}
          >
            <Icon size={14} aria-hidden className="shrink-0" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function MapPage() {
  const navigate = useNavigate();
  const [cities, setCities] = useState<CitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const { resolvedTheme } = useTheme();
  const [mapPreference, setMapPreference] = useState<ThemePreference>(getStoredMapTheme);

  const setMapTheme = useCallback((next: ThemePreference) => {
    setMapPreference(next);
    try {
      localStorage.setItem(MAP_THEME_STORAGE_KEY, next);
    } catch {
      // Storage unavailable — map theme still applies for this session.
    }
  }, []);

  const mapTheme: ResolvedTheme = mapPreference === "system" ? resolvedTheme : mapPreference;
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState<{ slug: string; nonce: number } | null>(null);
  const [resetNonce, setResetNonce] = useState(0);
  const [selected, setSelected] = useState<CitySummary | null>(null);
  const [hovered, setHovered] = useState<CitySummary | null>(null);
  // Ignore Leaflet mouseover until the pointer actually moves — otherwise a
  // marker sliding under a stationary cursor during fly-in opens the preview.
  const pointerMoved = useRef(false);

  useEffect(() => {
    let alive = true;
    const load = async (silent = false) => {
      try {
        const data = await api.cities();
        if (alive) setCities(data.cities);
      } catch (e) {
        console.error(e);
        if (alive && !silent) toast.error("Failed to load cities");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    const id = setInterval(() => void load(true), REFRESH_INTERVAL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const withTemp = useMemo(() => cities.filter((c) => c.temp_c != null), [cities]);
  const hottest = useMemo(
    () => withTemp.reduce<CitySummary | null>((a, c) => (a == null || (c.temp_c ?? -99) > (a.temp_c ?? -99) ? c : a), null),
    [withTemp],
  );
  const coldest = useMemo(
    () => withTemp.reduce<CitySummary | null>((a, c) => (a == null || (c.temp_c ?? 99) < (a.temp_c ?? 99) ? c : a), null),
    [withTemp],
  );
  const updated = useMemo(() => {
    const times = cities.map((c) => c.weather_updated_at).filter(Boolean) as string[];
    return times.length ? times.sort().at(-1)! : null;
  }, [cities]);

  const q = query.trim().toLowerCase();
  const matches = useMemo(
    () =>
      q
        ? cities
            .filter((c) => c.name_en.toLowerCase().includes(q) || c.slug.includes(q.replace(/\s+/g, "-")))
            .slice(0, 6)
        : [],
    [cities, q],
  );
  const dimmedSlugs = useMemo(() => {
    if (!q) return null;
    const all = new Set(matches.map((c) => c.slug));
    if (selected) all.add(selected.slug);
    return all;
  }, [q, matches, selected]);

  const preview = hovered ?? selected;
  const PreviewIcon = preview ? weatherGlyph(preview.weather_code) : null;

  function focusCity(city: CitySummary) {
    setSelected(city);
    setFocus((f) => ({ slug: city.slug, nonce: (f?.nonce ?? 0) + 1 }));
  }

  function resetView() {
    setSelected(null);
    setFocus(null);
    setQuery("");
    setResetNonce((n) => n + 1);
  }

  return (
    <div
      className="relative h-full min-h-0 overflow-hidden bg-[#111114]"
      onPointerMove={() => {
        pointerMoved.current = true;
      }}
    >
      {loading ? (
        <div className="flex h-full items-center justify-center gap-2 text-[var(--fg-muted)]">
          <Loader2 size={18} className="animate-spin text-[var(--wx-rain)]" aria-hidden />
          Loading map…
        </div>
      ) : (
        <>
          <div className="absolute top-3 right-3 z-[1000]">
            <MapThemeToggle value={mapPreference} onChange={setMapTheme} />
          </div>
          <IranMap
            cities={cities}
            theme={mapTheme}
            focus={focus}
            resetNonce={resetNonce}
            activeSlug={preview?.slug ?? null}
            dimmedSlugs={dimmedSlugs}
            onHover={(c) => {
              if (pointerMoved.current) setHovered(c);
            }}
          />
        </>
      )}

      {/* Header + search */}
      <div className={`pointer-events-auto absolute left-3 top-3 z-[600] w-[min(330px,calc(100%-24px))] rounded-2xl sm:left-4 sm:top-4 ${glass}`}>
        <div className="p-4 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold leading-tight tracking-tight text-white">
                Iran <span className="font-normal text-white/50">weather map</span>
              </h1>
              <p className="mt-0.5 text-xs text-white/55">
                {cities.length} cities
                {updated ? ` · updated ${updated.slice(11, 16)} UTC` : " · awaiting first sync"}
              </p>
            </div>
            <button
              type="button"
              onClick={resetView}
              aria-label="Reset view"
              title="Reset view"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Scan size={15} aria-hidden />
            </button>
          </div>

          <label className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 transition-colors focus-within:border-[var(--primary)]/70">
            <Search size={15} aria-hidden className="shrink-0 text-white/45" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches[0]) focusCity(matches[0]);
              }}
              placeholder="Search a city…"
              aria-label="Search a city"
              className="h-10 w-full bg-transparent text-sm text-white placeholder:text-white/40 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="shrink-0 text-white/45 transition-colors hover:text-white"
              >
                <X size={15} aria-hidden />
              </button>
            ) : null}
          </label>

          {q && (
            <ul className="mt-2 max-h-56 overflow-y-auto" aria-label="Search results">
              {matches.length ? (
                matches.map((c) => {
                  const { Icon, className } = weatherGlyph(c.weather_code);
                  return (
                    <li key={c.slug}>
                      <button
                        type="button"
                        onClick={() => focusCity(c)}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-white/8"
                      >
                        <Icon size={16} aria-hidden className={className} />
                        <span className="min-w-0 flex-1 truncate text-white/90">{c.name_en}</span>
                        <span className="text-xs text-white/45">{c.label_en}</span>
                        <span className="tabular-nums font-semibold" style={{ color: tempColor(c.temp_c) }}>
                          {temp(c.temp_c)}
                        </span>
                      </button>
                    </li>
                  );
                })
              ) : (
                <li className="px-2 py-2 text-sm text-white/45">No city matches “{query.trim()}”.</li>
              )}
            </ul>
          )}
        </div>

        {(hottest || coldest) && (
          <div className="flex border-t border-white/10">
            {coldest ? (
              <StatChip
                icon={<Snowflake size={13} aria-hidden className="text-[#38bdf8]" />}
                label="Coldest"
                city={coldest}
                onClick={() => focusCity(coldest)}
              />
            ) : null}
            {hottest ? (
              <StatChip
                icon={<Flame size={13} aria-hidden className="text-[#fb923c]" />}
                label="Hottest"
                city={hottest}
                onClick={() => focusCity(hottest)}
              />
            ) : null}
          </div>
        )}
      </div>

      {/* Hovered / selected city preview */}
      <AnimatePresence mode="wait">
        {preview && PreviewIcon ? (
          <motion.div
            key={preview.slug}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ type: "spring", bounce: 0, duration: 0.35 }}
            className={`pointer-events-auto absolute bottom-3 left-3 right-3 z-[600] rounded-2xl sm:bottom-4 sm:left-4 sm:right-auto sm:w-80 ${glass}`}
          >
            <div className="h-1 rounded-t-2xl" style={{ background: tempColor(preview.temp_c) }} />
            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-widest text-white/45">
                    <MapPin size={11} aria-hidden />
                    {hovered && selected && hovered.slug !== selected.slug ? "Preview" : "Now"}
                  </div>
                  <h2 className="mt-0.5 truncate text-lg font-semibold leading-tight text-white">
                    {preview.name_en}
                  </h2>
                  <p className="text-xs text-white/55">{preview.label_en}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <PreviewIcon.Icon size={30} aria-hidden className={PreviewIcon.className} />
                  <span
                    className="text-4xl font-semibold tabular-nums tracking-tight"
                    style={{ color: tempColor(preview.temp_c) }}
                  >
                    {temp(preview.temp_c)}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/60">
                <span className="inline-flex items-center gap-1">
                  <Droplets size={12} aria-hidden className="text-[var(--wx-humidity)]" />
                  {preview.humidity != null ? `${Math.round(preview.humidity)}% humidity` : "Humidity —"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Wind size={12} aria-hidden className="text-[var(--wx-wind)]" />
                  {preview.wind_kmh != null ? `${Math.round(preview.wind_kmh)} km/h wind` : "Wind —"}
                </span>
              </div>

              <button
                type="button"
                onClick={() => navigate(`/cities/${preview.slug}`)}
                className="mt-3.5 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-white text-sm font-semibold text-[#141414] transition-colors hover:bg-white/85"
              >
                View forecast
                <ArrowRight size={15} aria-hidden />
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Temperature legend */}
      <div
        className={`pointer-events-auto absolute bottom-24 right-3 z-[600] hidden w-52 rounded-xl px-3.5 py-2.5 sm:right-4 md:block ${glass}`}
        aria-label={`Temperature scale, ${TEMP_MIN} to ${TEMP_MAX} degrees`}
      >
        <div className="mb-1.5 text-[10px] font-medium uppercase tracking-widest text-white/45">
          Temperature
        </div>
        <div className="h-2 rounded-full" style={{ background: TEMP_GRADIENT }} />
        <div className="mt-1 flex justify-between text-[10px] tabular-nums text-white/55">
          <span>{TEMP_MIN}°</span>
          <span>14°</span>
          <span>{TEMP_MAX}°+</span>
        </div>
      </div>
    </div>
  );
}

function StatChip({
  icon,
  label,
  city,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  city: CitySummary;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-1 items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-white/8"
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-medium uppercase tracking-widest text-white/40">{label}</span>
        <span className="block truncate text-sm font-medium text-white/90">{city.name_en}</span>
      </span>
      <span className="tabular-nums text-base font-semibold" style={{ color: tempColor(city.temp_c) }}>
        {temp(city.temp_c)}
      </span>
    </button>
  );
}

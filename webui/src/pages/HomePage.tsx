import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowRight,
  Bookmark,
  Clock,
  Droplets,
  Flame,
  Gauge,
  History,
  Loader2,
  MapPin,
  Search,
  Snowflake,
  Sparkles,
  Star,
  Thermometer,
  Wind,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PrecipChance } from "../components/PrecipChance";
import { WeatherBackdrop } from "../components/WeatherBackdrop";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Skeleton } from "../components/ui/skeleton";
import {
  api,
  REFRESH_INTERVAL_MS,
  type CitySummary,
  type PlaceHit,
} from "../lib/api";
import { temp } from "../lib/format";
import { weatherGlyph } from "../lib/weatherIcon";
import { cn } from "@/lib/utils";
import {
  clearRecentSearches,
  loadCitiesCache,
  loadFavoriteSlugs,
  loadRecentSearches,
  loadSavedPlaces,
  pushRecentSearch,
  removeSavedPlace,
  saveCitiesCache,
  saveFavoriteSlugs,
  upsertSavedPlace,
  type RecentSearch,
  type SavedPlace,
} from "../lib/places";

type SearchOption =
  | { kind: "city"; city: CitySummary }
  | { kind: "place"; hit: PlaceHit };

const POPULAR_SLUGS = ["tehran", "mashhad", "isfahan", "shiraz", "tabriz", "yazd"];

function placePath(place: Pick<SavedPlace, "name" | "admin1" | "country" | "lat" | "lon">): string {
  const params = new URLSearchParams({
    lat: String(place.lat),
    lon: String(place.lon),
    name: place.name,
  });
  if (place.admin1) params.set("admin1", place.admin1);
  if (place.country) params.set("country", place.country);
  return `/location?${params.toString()}`;
}

function hitToSaved(hit: PlaceHit): SavedPlace {
  return {
    name: hit.name ?? "Unknown place",
    admin1: hit.admin1,
    country: hit.country,
    lat: hit.lat,
    lon: hit.lon,
    savedAt: Date.now(),
  };
}

function formatPopulation(n: number | null | undefined): string | null {
  if (n == null || n <= 0) return null;
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

function tehranTime(now: Date): { greeting: string; clock: string; dateLine: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
  const greeting =
    hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  const dateLine = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
  return { greeting, clock, dateLine };
}

export function HomePage() {
  const navigate = useNavigate();
  // Render instantly from the browser-cached city index, then refresh live.
  const [cities, setCities] = useState<CitySummary[]>(() => loadCitiesCache()?.cities ?? []);
  const [fromCache, setFromCache] = useState(() => loadCitiesCache() != null);
  const [loading, setLoading] = useState(() => loadCitiesCache() == null);
  const [loadError, setLoadError] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(loadFavoriteSlugs);
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(loadSavedPlaces);
  const [recent, setRecent] = useState<RecentSearch[]>(loadRecentSearches);
  const [now, setNow] = useState(() => new Date());

  // --- search state ---
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [remoteHits, setRemoteHits] = useState<PlaceHit[]>([]);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteDone, setRemoteDone] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchRequestId = useRef(0);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const loadCities = useCallback(async (silent = false) => {
    try {
      const data = await api.cities();
      setCities(data.cities);
      setFromCache(false);
      setLoadError(false);
      saveCitiesCache(data.cities);
    } catch (e) {
      console.error(e);
      if (!silent) toast.error("Failed to load cities — showing saved copy if available");
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCities();
    const id = setInterval(() => void loadCities(true), REFRESH_INTERVAL_MS);
    return () => clearInterval(id);
  }, [loadCities]);

  // Debounce typing, then search every place in Iran via the geocoder.
  useEffect(() => {
    const trimmed = query.trim();
    const id = setTimeout(() => setDebouncedQuery(trimmed), 280);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    if (debouncedQuery.length < 2) {
      setRemoteHits([]);
      setRemoteLoading(false);
      setRemoteDone(false);
      return;
    }
    const requestId = ++searchRequestId.current;
    setRemoteLoading(true);
    setRemoteDone(false);
    api
      .searchPlaces(debouncedQuery, 10)
      .then((res) => {
        if (requestId !== searchRequestId.current) return;
        // The dashboard searches Iran only — drop any same-name places abroad.
        setRemoteHits(res.results.filter((hit) => hit.country === "Iran"));
      })
      .catch((e) => {
        console.error(e);
        if (requestId === searchRequestId.current) setRemoteHits([]);
      })
      .finally(() => {
        if (requestId !== searchRequestId.current) return;
        setRemoteLoading(false);
        setRemoteDone(true);
      });
  }, [debouncedQuery]);

  const localMatches = useMemo(() => {
    const q = debouncedQuery.toLowerCase();
    if (q.length < 2) return [];
    return cities.filter((c) => c.name_en.toLowerCase().includes(q));
  }, [cities, debouncedQuery]);

  const options = useMemo<SearchOption[]>(
    () => [
      ...localMatches.map((city): SearchOption => ({ kind: "city", city })),
      ...remoteHits.map((hit): SearchOption => ({ kind: "place", hit })),
    ],
    [localMatches, remoteHits],
  );

  useEffect(() => setActiveIndex(-1), [debouncedQuery, remoteHits]);

  const featured = useMemo(() => {
    const fav = favorites
      .map((slug) => cities.find((c) => c.slug === slug))
      .find((c) => c?.temp_c != null);
    if (fav) return fav;
    return (
      cities.find((c) => c.slug === "tehran") ?? cities.find((c) => c.temp_c != null) ?? cities[0]
    );
  }, [cities, favorites]);

  const hottest = useMemo(
    () =>
      cities.reduce<CitySummary | null>(
        (best, c) => (c.temp_c != null && (best == null || c.temp_c > (best.temp_c ?? -Infinity)) ? c : best),
        null,
      ),
    [cities],
  );
  const coldest = useMemo(
    () =>
      cities.reduce<CitySummary | null>(
        (best, c) => (c.temp_c != null && (best == null || c.temp_c < (best.temp_c ?? Infinity)) ? c : best),
        null,
      ),
    [cities],
  );
  const windiest = useMemo(
    () =>
      cities.reduce<CitySummary | null>(
        (best, c) =>
          c.wind_kmh != null && (best == null || c.wind_kmh > (best.wind_kmh ?? -Infinity)) ? c : best,
        null,
      ),
    [cities],
  );

  const sortedCities = useMemo(() => {
    const favSet = new Set(favorites);
    return [...cities].sort((a, b) => {
      const favDiff = Number(favSet.has(b.slug)) - Number(favSet.has(a.slug));
      return favDiff !== 0 ? favDiff : a.name_en.localeCompare(b.name_en);
    });
  }, [cities, favorites]);

  const popular = useMemo(
    () =>
      POPULAR_SLUGS.map((slug) => cities.find((c) => c.slug === slug)).filter(
        (c): c is CitySummary => c != null,
      ),
    [cities],
  );

  const { greeting, clock, dateLine } = tehranTime(now);
  const trimmedQuery = query.trim();

  const toggleFavorite = (slug: string) => {
    setFavorites((prev) => {
      const next = prev.includes(slug) ? prev.filter((s) => s !== slug) : [slug, ...prev];
      saveFavoriteSlugs(next);
      return next;
    });
  };

  const openCity = (city: CitySummary) => {
    setRecent(
      pushRecentSearch({ kind: "city", slug: city.slug, label: city.name_en }),
    );
    setDropdownOpen(false);
    navigate(`/cities/${city.slug}`);
  };

  const openPlace = (place: SavedPlace) => {
    // Opening a searched place also stores it in this browser for next time.
    setSavedPlaces(upsertSavedPlace(place));
    setRecent(pushRecentSearch({ kind: "place", place }));
    setDropdownOpen(false);
    navigate(placePath(place));
  };

  const openRecent = (item: RecentSearch) => {
    if (item.kind === "city") {
      setDropdownOpen(false);
      navigate(`/cities/${item.slug}`);
    } else {
      openPlace(item.place);
    }
  };

  const selectOption = (option: SearchOption) => {
    if (option.kind === "city") openCity(option.city);
    else openPlace(hitToSaved(option.hit));
  };

  const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setDropdownOpen(true);
      setActiveIndex((i) => (options.length ? (i + 1) % options.length : -1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (options.length ? (i <= 0 ? options.length - 1 : i - 1) : -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const option = options[activeIndex] ?? options[0];
      if (option) selectOption(option);
    } else if (e.key === "Escape") {
      setDropdownOpen(false);
    }
  };

  const featuredGlyph = featured ? weatherGlyph(featured.weather_code) : null;
  const FeaturedIcon = featuredGlyph?.Icon;

  return (
    <motion.div
      className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", bounce: 0, duration: 0.4 }}
    >
      {/* ---------- Hero + search ---------- */}
      <Card className="relative overflow-hidden rounded-xl">
        <div className="absolute inset-0 overflow-hidden rounded-xl">
          {featured ? (
            <WeatherBackdrop
              code={featured.weather_code}
              isDay={featured.is_day}
              tempC={featured.temp_c}
              windKmh={featured.wind_kmh}
            />
          ) : null}
        </div>
        <div className="relative p-5 sm:p-7">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            <Sparkles size={13} aria-hidden className="text-[var(--wx-partly)]" />
            {greeting} · {dateLine} · Tehran {clock}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Iran weather, at a glance
          </h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Search any city or town in Iran — or pick up where you left off. Your places are
            saved in this browser.
          </p>

          <div className="mt-6 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            {/* Search */}
            <div className="relative w-full max-w-xl">
              <div className="relative">
                <Search
                  size={18}
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setDropdownOpen(true);
                  }}
                  onFocus={() => setDropdownOpen(true)}
                  onBlur={() => setDropdownOpen(false)}
                  onKeyDown={onSearchKeyDown}
                  type="text"
                  role="combobox"
                  aria-expanded={dropdownOpen}
                  aria-controls="home-search-options"
                  aria-label="Search cities in Iran"
                  placeholder="Search any city in Iran… e.g. Rasht, Yazd, تهران"
                  className="h-12 rounded-lg bg-elevated pr-10 pl-10 shadow-sm"
                />
                {remoteLoading ? (
                  <Loader2
                    size={16}
                    className="absolute top-1/2 right-3 -translate-y-1/2 animate-spin text-[var(--wx-rain)]"
                    aria-hidden
                  />
                ) : trimmedQuery ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Clear search"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setQuery("")}
                    className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground"
                  >
                    <X size={15} />
                  </Button>
                ) : null}
              </div>

              {dropdownOpen ? (
                <div
                  id="home-search-options"
                  role="listbox"
                  className="absolute inset-x-0 top-full z-30 mt-2 max-h-[420px] overflow-y-auto rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-xl"
                >
                  {trimmedQuery.length < 2 ? (
                    recent.length ? (
                      <>
                        <div className="flex items-center justify-between px-2 pt-1.5 pb-1">
                          <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                            <History size={12} aria-hidden /> Recent searches
                          </span>
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              clearRecentSearches();
                              setRecent([]);
                            }}
                            className="h-auto p-0 text-[11px]"
                          >
                            Clear
                          </Button>
                        </div>
                        {recent.map((item) =>
                          item.kind === "city" ? (
                            <button
                              key={`city:${item.slug}`}
                              type="button"
                              role="option"
                              aria-selected={false}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => openRecent(item)}
                              className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm hover:bg-muted"
                            >
                              <MapPin size={15} aria-hidden className="shrink-0 text-[var(--wx-rain)]" />
                              <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
                              <span className="text-xs text-muted-foreground">Tracked city</span>
                            </button>
                          ) : (
                            <button
                              key={`place:${item.place.lat},${item.place.lon}`}
                              type="button"
                              role="option"
                              aria-selected={false}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => openRecent(item)}
                              className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm hover:bg-muted"
                            >
                              <MapPin size={15} aria-hidden className="shrink-0 text-[var(--wx-partly)]" />
                              <span className="min-w-0 flex-1 truncate font-medium">{item.place.name}</span>
                              <span className="truncate text-xs text-muted-foreground">
                                {[item.place.admin1, item.place.country].filter(Boolean).join(" · ")}
                              </span>
                            </button>
                          ),
                        )}
                      </>
                    ) : (
                      <p className="px-3 py-3 text-sm text-muted-foreground">
                        Type at least 2 characters to search every city and town in Iran.
                      </p>
                    )
                  ) : (
                    <>
                      {localMatches.length ? (
                        <>
                          <p className="px-2 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                            Tracked cities
                          </p>
                          {localMatches.map((city, i) => {
                            const { Icon, className: wxColor } = weatherGlyph(city.weather_code);
                            const active = i === activeIndex;
                            return (
                              <button
                                key={city.slug}
                                type="button"
                                role="option"
                                aria-selected={active}
                                onMouseDown={(e) => e.preventDefault()}
                                onMouseEnter={() => setActiveIndex(i)}
                                onClick={() => openCity(city)}
                                className={cn(
                                  "flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm hover:bg-muted",
                                  active && "bg-muted",
                                )}
                              >
                                <MapPin size={15} aria-hidden className="shrink-0 text-[var(--wx-rain)]" />
                                <span className="min-w-0 flex-1 truncate font-medium">{city.name_en}</span>
                                <Icon size={16} aria-hidden className={wxColor} />
                                <span className="font-semibold tabular-nums">{temp(city.temp_c)}</span>
                              </button>
                            );
                          })}
                        </>
                      ) : null}
                      <p className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                        All places in Iran
                      </p>
                      {remoteLoading ? (
                        <p className="flex items-center gap-2 px-2 py-2.5 text-sm text-muted-foreground">
                          <Loader2 size={15} className="animate-spin" aria-hidden /> Searching Iran…
                        </p>
                      ) : remoteHits.length ? (
                        remoteHits.map((hit, i) => {
                          const index = localMatches.length + i;
                          const active = index === activeIndex;
                          const population = formatPopulation(hit.population);
                          return (
                            <button
                              key={`${hit.lat},${hit.lon}`}
                              type="button"
                              role="option"
                              aria-selected={active}
                              onMouseDown={(e) => e.preventDefault()}
                              onMouseEnter={() => setActiveIndex(index)}
                              onClick={() => openPlace(hitToSaved(hit))}
                              className={cn(
                                "flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm hover:bg-muted",
                                active && "bg-muted",
                              )}
                            >
                              <MapPin size={15} aria-hidden className="shrink-0 text-[var(--wx-partly)]" />
                              <span className="min-w-0 flex-1 truncate">
                                <span className="font-medium">{hit.name ?? "Unknown place"}</span>
                                <span className="ml-2 truncate text-xs text-muted-foreground">
                                  {[hit.admin1, hit.country, population].filter(Boolean).join(" · ")}
                                </span>
                              </span>
                              <span className="shrink-0 text-xs font-medium text-link">
                                View &amp; save
                              </span>
                            </button>
                          );
                        })
                      ) : remoteDone ? (
                        <p className="px-2 py-2.5 text-sm text-muted-foreground">
                          No places in Iran match “{debouncedQuery}”.
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}

              {popular.length ? (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Popular:</span>
                  {popular.map((city) => (
                    <Button
                      key={city.slug}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openCity(city)}
                      className="h-7 rounded-full bg-elevated px-2.5 text-xs"
                    >
                      {city.name_en}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Featured city */}
            {featured && FeaturedIcon ? (
              <div className="flex items-end gap-4 lg:pb-1">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Star size={12} aria-hidden className="text-[var(--warning)]" />
                    {favorites.includes(featured.slug) ? "Your top city" : "Featured now"}
                  </p>
                  <Link
                    to={`/cities/${featured.slug}`}
                    className="mt-0.5 inline-flex items-center gap-1 text-lg font-semibold hover:text-link"
                  >
                    {featured.name_en}
                    <ArrowRight size={16} aria-hidden />
                  </Link>
                  <p className="text-sm text-muted-foreground">{featured.label_en}</p>
                </div>
                <FeaturedIcon
                  size={44}
                  aria-hidden
                  className={`${featuredGlyph.className} wx-hero-icon shrink-0`}
                />
                <div className="text-6xl font-semibold tracking-tight tabular-nums">
                  {temp(featured.temp_c)}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </Card>

      {fromCache && loadError ? (
        <p
          className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground"
          role="status"
        >
          <Clock size={13} aria-hidden />
          Live refresh failed — showing the copy saved in this browser from your last visit.
        </p>
      ) : null}

      {/* ---------- Saved places (browser storage) ---------- */}
      {savedPlaces.length ? (
        <section aria-label="Saved places">
          <h2 className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold">
            <Bookmark size={16} aria-hidden className="text-[var(--wx-partly)]" />
            Saved in this browser
            <span className="text-xs font-normal text-muted-foreground">
              Places you opened from search — stored locally, no account needed
            </span>
          </h2>
          <div className="scrollbar-thin flex gap-3 overflow-x-auto pb-1">
            {savedPlaces.map((place) => (
              <Card
                key={`${place.lat},${place.lon}`}
                className="group w-52 shrink-0 p-3.5 transition-colors hover:border-primary"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openPlace(place)}
                    className="min-w-0 text-left"
                  >
                    <span className="block truncate font-semibold">{place.name}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {[place.admin1, place.country].filter(Boolean).join(" · ") || "Iran"}
                    </span>
                    <span className="mt-1 block text-[11px] text-muted-foreground tabular-nums">
                      {place.lat.toFixed(2)}°, {place.lon.toFixed(2)}°
                    </span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${place.name} from saved places`}
                    onClick={() => setSavedPlaces(removeSavedPlace(place))}
                    className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-destructive focus-visible:opacity-100"
                  >
                    <X size={14} />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      {/* ---------- KPI strip ---------- */}
      <section aria-label="Country extremes" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiTile
          icon={Flame}
          iconClass="text-[var(--wx-temp)]"
          label="Hottest now"
          value={hottest ? `${hottest.name_en} · ${temp(hottest.temp_c)}` : "—"}
        />
        <KpiTile
          icon={Snowflake}
          iconClass="text-[var(--wx-snow)]"
          label="Coldest now"
          value={coldest ? `${coldest.name_en} · ${temp(coldest.temp_c)}` : "—"}
        />
        <KpiTile
          icon={Wind}
          iconClass="text-[var(--wx-wind)]"
          label="Windiest now"
          value={
            windiest
              ? `${windiest.name_en} · ${windiest.wind_kmh != null ? Math.round(windiest.wind_kmh) : "—"} km/h`
              : "—"
          }
        />
        <KpiTile
          icon={Gauge}
          iconClass="text-[var(--wx-vis)]"
          label="Cities tracked"
          value={cities.length ? `${cities.length} cities` : "—"}
          sub={featured?.weather_updated_at ? `Updated ${featured.weather_updated_at.slice(11, 16)} UTC` : undefined}
        />
      </section>

      {/* ---------- City grid ---------- */}
      <section aria-label="Tracked cities">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <MapPin size={16} aria-hidden className="text-[var(--wx-rain)]" />
            Tracked cities
            {cities.length ? (
              <span className="text-xs font-normal text-muted-foreground">
                {cities.length} cities · ★ to keep favourites on top
              </span>
            ) : null}
          </h2>
          <div className="flex gap-3 text-xs font-medium">
            <Link to="/map" className="inline-flex items-center gap-1 text-link hover:underline">
              Open map <ArrowRight size={12} aria-hidden />
            </Link>
            <Link to="/forecast" className="inline-flex items-center gap-1 text-link hover:underline">
              6-day forecast <ArrowRight size={12} aria-hidden />
            </Link>
          </div>
        </div>

        {loading && !cities.length ? (
          <CityGridSkeleton />
        ) : !cities.length ? (
          <Card>
            <CardContent className="p-5">
              <p className="text-sm font-medium">Could not load cities</p>
              <p className="mt-1 text-sm text-muted-foreground">
                The weather service did not respond. Search above still works for any place in Iran.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-4"
                onClick={() => {
                  setLoading(true);
                  void loadCities();
                }}
              >
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {sortedCities.map((city) => {
              const { Icon, className: wxColor } = weatherGlyph(city.weather_code);
              const isFavorite = favorites.includes(city.slug);
              return (
                <Card
                  key={city.slug}
                  className="group relative transition-all duration-150 hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
                >
                  <Link to={`/cities/${city.slug}`} className="block p-4" aria-label={`Open ${city.name_en}`}>
                    <div className="flex items-start justify-between gap-3 pr-8">
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold">{city.name_en}</h3>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">{city.label_en}</p>
                      </div>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <Icon size={22} aria-hidden className={wxColor} />
                        <span className="text-2xl font-semibold tabular-nums">{temp(city.temp_c)}</span>
                      </span>
                    </div>
                    <div className="mt-3 flex items-center gap-4 border-t border-border pt-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Droplets size={12} aria-hidden className="text-[var(--wx-humidity)]" />
                        {city.humidity != null ? `${Math.round(city.humidity)}%` : "—"}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Wind size={12} aria-hidden className="text-[var(--wx-wind)]" />
                        {city.wind_kmh != null ? `${Math.round(city.wind_kmh)} km/h` : "—"}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Thermometer size={12} aria-hidden className="text-[var(--wx-temp)]" />
                        {temp(city.feels_like_c)}
                      </span>
                      <PrecipChance
                        pct={city.today_precip_probability_pct}
                        code={city.weather_code}
                        className="text-xs"
                      />
                    </div>
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={isFavorite ? `Unstar ${city.name_en}` : `Star ${city.name_en}`}
                    aria-pressed={isFavorite}
                    title={isFavorite ? "Remove from favourites" : "Pin to top"}
                    onClick={() => toggleFavorite(city.slug)}
                    className={cn(
                      "absolute top-2 right-2 size-7",
                      isFavorite
                        ? "text-[var(--warning)]"
                        : "text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                    )}
                  >
                    <Star size={15} fill={isFavorite ? "currentColor" : "none"} aria-hidden />
                  </Button>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </motion.div>
  );
}

function KpiTile({
  icon: Icon,
  iconClass,
  label,
  value,
  sub,
}: {
  icon: typeof Flame;
  iconClass: string;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <Card className="p-3.5">
      <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        <Icon size={13} aria-hidden className={iconClass} />
        {label}
      </p>
      <p className="mt-1 truncate text-base font-semibold tabular-nums">{value}</p>
      {sub ? <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p> : null}
    </Card>
  );
}

function CityGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy="true">
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-28 rounded-lg border border-border bg-card" />
      ))}
      <span className="sr-only">Loading cities…</span>
    </div>
  );
}

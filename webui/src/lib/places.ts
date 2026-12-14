import type { CitySummary } from "./api";

/**
 * Browser-side storage for the home dashboard (localStorage):
 * favourite seeded cities, arbitrary saved places (anywhere in Iran),
 * recent searches, and a cached copy of the city index so the dashboard
 * renders instantly from the last visit and keeps working offline.
 */

export type SavedPlace = {
  name: string;
  admin1: string | null;
  country: string | null;
  lat: number;
  lon: number;
  savedAt: number;
};

export type RecentSearch =
  | { kind: "city"; slug: string; label: string; sublabel?: string }
  | { kind: "place"; place: SavedPlace };

const FAVORITES_KEY = "wegent_home_favorite_slugs";
const SAVED_KEY = "wegent_home_saved_places";
const RECENT_KEY = "wegent_home_recent_searches";
const CITIES_CACHE_KEY = "wegent_home_cities_cache";

const MAX_SAVED_PLACES = 24;
const MAX_RECENT = 8;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full/blocked: the dashboard still works, just unpersisted.
  }
}

// --- favourites (seeded city slugs) -----------------------------------------

export function loadFavoriteSlugs(): string[] {
  const slugs = read<unknown>(FAVORITES_KEY, []);
  return Array.isArray(slugs) ? slugs.filter((s): s is string => typeof s === "string") : [];
}

export function saveFavoriteSlugs(slugs: string[]) {
  write(FAVORITES_KEY, slugs);
}

// --- saved places (arbitrary Iran places from search) ------------------------

export function loadSavedPlaces(): SavedPlace[] {
  const places = read<unknown>(SAVED_KEY, []);
  if (!Array.isArray(places)) return [];
  return places.filter(
    (p): p is SavedPlace =>
      typeof p === "object" && p != null && typeof (p as SavedPlace).name === "string",
  );
}

function samePlace(a: SavedPlace, b: SavedPlace): boolean {
  return Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01;
}

export function isPlaceSaved(place: Pick<SavedPlace, "lat" | "lon">): boolean {
  return loadSavedPlaces().some((p) => samePlace(p, place as SavedPlace));
}

/** Insert/update a place (most recent first) and return the new list. */
export function upsertSavedPlace(place: Omit<SavedPlace, "savedAt">): SavedPlace[] {
  const entry: SavedPlace = { ...place, savedAt: Date.now() };
  const rest = loadSavedPlaces().filter((p) => !samePlace(p, entry));
  const next = [entry, ...rest].slice(0, MAX_SAVED_PLACES);
  write(SAVED_KEY, next);
  return next;
}

export function removeSavedPlace(place: Pick<SavedPlace, "lat" | "lon">): SavedPlace[] {
  const next = loadSavedPlaces().filter((p) => !samePlace(p, place as SavedPlace));
  write(SAVED_KEY, next);
  return next;
}

// --- recent searches ----------------------------------------------------------

export function loadRecentSearches(): RecentSearch[] {
  const items = read<unknown>(RECENT_KEY, []);
  return Array.isArray(items) ? (items as RecentSearch[]) : [];
}

function recentKey(item: RecentSearch): string {
  return item.kind === "city" ? `city:${item.slug}` : `place:${item.place.lat},${item.place.lon}`;
}

/** Prepend an item, dropping any older duplicate; returns the new list. */
export function pushRecentSearch(item: RecentSearch): RecentSearch[] {
  const key = recentKey(item);
  const next = [item, ...loadRecentSearches().filter((r) => recentKey(r) !== key)].slice(
    0,
    MAX_RECENT,
  );
  write(RECENT_KEY, next);
  return next;
}

export function clearRecentSearches() {
  write(RECENT_KEY, []);
}

// --- cached city index ----------------------------------------------------------

export type CitiesCache = { savedAt: number; cities: CitySummary[] };

export function loadCitiesCache(): CitiesCache | null {
  const cache = read<CitiesCache | null>(CITIES_CACHE_KEY, null);
  if (!cache || !Array.isArray(cache.cities) || cache.cities.length === 0) return null;
  return cache;
}

export function saveCitiesCache(cities: CitySummary[]) {
  write(CITIES_CACHE_KEY, { savedAt: Date.now(), cities } satisfies CitiesCache);
}

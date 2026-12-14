import { useCallback, useEffect, useState } from "react";
import { Loader2, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import clsx from "clsx";
import { toast } from "sonner";
import { IranMap } from "../components/IranMap";
import { api, REFRESH_INTERVAL_MS, type CitySummary } from "../lib/api";
import { useTheme, type ResolvedTheme, type ThemePreference } from "../lib/theme";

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

  return (
    <div className="relative h-full min-h-0">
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
          <IranMap cities={cities} theme={mapTheme} />
        </>
      )}
    </div>
  );
}

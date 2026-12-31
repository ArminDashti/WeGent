import { useTheme, type ThemePreference } from "@/lib/theme";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "System", icon: Monitor },
  { value: "dark", label: "Dark+", icon: Moon },
  { value: "light", label: "Light", icon: Sun },
];

/** Segmented System / Dark+ / Light switch pinned to the bottom of the sidebar. */
export function ThemeToggle({ collapsed }: { collapsed: boolean }) {
  const { preference, setTheme } = useTheme();

  return (
    <div className="border-t border-border p-2">
      <div
        role="group"
        aria-label="Theme"
        className={cn(
          "gap-1 rounded-md border border-border bg-[var(--bg)] p-1",
          collapsed ? "flex flex-col" : "flex",
        )}
      >
        {OPTIONS.map(({ value, label, icon: Icon }) => {
          const active = preference === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              aria-label={`${label} theme`}
              title={`${label} theme`}
              onClick={() => setTheme(value)}
              className={cn(
                "inline-flex h-9 items-center justify-center gap-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors duration-150",
                collapsed ? "w-full px-2" : "flex-1 px-1.5",
                active
                  ? "bg-[var(--bg-selected)] text-[var(--fg)]"
                  : "text-muted-foreground hover:bg-accent hover:text-[var(--fg)]",
              )}
            >
              <Icon size={14} aria-hidden className="shrink-0" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

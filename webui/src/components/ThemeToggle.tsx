import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
import { useTheme, type ThemePreference } from "../lib/theme";

const OPTIONS: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: "system", label: "System", icon: Monitor },
  { value: "dark", label: "Dark+", icon: Moon },
  { value: "light", label: "Light", icon: Sun },
];

export function ThemeToggle({ collapsed }: { collapsed: boolean }) {
  const { preference, setTheme } = useTheme();

  return (
    <div className="border-t border-border p-2">
      <div
        role="group"
        aria-label="Theme"
        className={cn(
          "gap-1 rounded-md border border-border bg-background p-1",
          collapsed ? "flex flex-col" : "flex",
        )}
      >
        {OPTIONS.map(({ value, label, icon: Icon }) => {
          const active = preference === value;
          return (
            <Button
              key={value}
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={active}
              aria-label={`${label} theme`}
              title={`${label} theme`}
              onClick={() => setTheme(value)}
              className={cn(
                "h-8 gap-1.5 px-2 text-xs",
                collapsed ? "w-full" : "flex-1",
                active
                  ? "bg-accent text-foreground hover:bg-accent"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon size={14} aria-hidden className="shrink-0" />
            </Button>
          );
        })}
      </div>
    </div>
  );
}

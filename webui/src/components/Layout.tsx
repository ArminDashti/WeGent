import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  CalendarDays,
  CloudSun,
  Github,
  LayoutDashboard,
  Map,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
} from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
import { api, type Account } from "@/lib/api";

const nav = [
  { to: "/", label: "Home", icon: LayoutDashboard, end: true, color: "text-[var(--wx-partly)]" },
  { to: "/map", label: "Map", icon: Map, end: false, color: "text-[var(--wx-rain)]" },
  { to: "/forecast", label: "Forecast", icon: CalendarDays, color: "text-[var(--wx-partly)]" },
];

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

function navLinkClass(isActive: boolean) {
  return cn(
    "flex h-10 items-center gap-3 rounded-md px-2.5 text-sm transition-colors duration-150",
    isActive
      ? "bg-background font-medium text-foreground"
      : "text-muted-foreground hover:bg-background hover:text-foreground",
  );
}

/** Lowest sidebar entry: "Sign in" for guests, avatar + name for signed-in users. */
function AccountEntry({ collapsed }: { collapsed: boolean }) {
  const location = useLocation();
  const { pathname } = location;
  const [account, setAccount] = useState<Account | null>(null);

  // Refetch on navigation so sign-in/sign-out (which navigate) update the entry.
  useEffect(() => {
    let alive = true;
    api
      .me()
      .then((res) => {
        if (alive) setAccount(res.account);
      })
      .catch(() => {
        if (alive) setAccount(null);
      });
    return () => {
      alive = false;
    };
  }, [pathname]);

  const signedIn = account?.kind === "user";
  const name =
    [account?.first_name, account?.last_name].filter(Boolean).join(" ").trim() ||
    account?.display_name ||
    account?.email ||
    "";
  const label = signedIn ? name || "My account" : "Sign in";

  return (
    <div className="border-t border-border p-2">
      <NavLink
        to={signedIn ? "/my-account" : "/account"}
        // Guests get the sign-in/sign-up modal over the current page (see App);
        // the background location is where closing the modal returns to. While
        // the modal is already open, keep the original background page.
        state={
          signedIn
            ? undefined
            : {
                backgroundLocation:
                  pathname === "/account"
                    ? (location.state as { backgroundLocation?: unknown } | null)?.backgroundLocation
                    : { pathname, search: location.search, hash: location.hash },
              }
        }
        aria-label={signedIn ? `My account — ${label}` : "Sign in"}
        title={collapsed ? label : undefined}
        className={({ isActive }) => navLinkClass(isActive)}
      >
        {signedIn ? (
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
          >
            {initialsOf(label)}
          </span>
        ) : (
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-background"
          >
            <UserRound size={15} className="text-muted-foreground" />
          </span>
        )}
        {!collapsed && <span className="min-w-0 flex-1 truncate font-medium">{label}</span>}
      </NavLink>
    </div>
  );
}

export function Layout() {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="flex h-full min-h-0 bg-background text-foreground">
      <aside
        className={cn(
          "flex shrink-0 flex-col border-r border-border bg-sidebar transition-[width] duration-200",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b border-border px-2.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-muted-foreground"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
          {!collapsed && (
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background">
                <CloudSun size={16} aria-hidden className="text-[var(--wx-partly)]" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold tracking-tight">Wegent</div>
                <div className="truncate text-xs text-muted-foreground">Iran weather</div>
              </div>
            </div>
          )}
        </div>

        <nav className="flex flex-1 flex-col gap-1 p-2" aria-label="Main">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <item.icon size={18} aria-hidden className={cn("shrink-0", item.color)} />
              {!collapsed && <span>{item.label}</span>}
            </NavLink>
          ))}
        </nav>

        <AccountEntry collapsed={collapsed} />
        <ThemeToggle collapsed={collapsed} />
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <main className="min-h-0 min-w-0 flex-1 overflow-auto">
          <Outlet />
        </main>
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-background px-4 py-2 text-xs text-muted-foreground">
          <a
            href="https://github.com/ArminDashti/WeGent"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
          >
            <Github size={13} aria-hidden />
            GitHub
          </a>
          <span>Created by Armin Dashti</span>
        </footer>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { CalendarDays, CloudSun, LayoutDashboard, Map, PanelLeftClose, PanelLeftOpen, UserRound } from "lucide-react";
import clsx from "clsx";
import { ThemeToggle } from "./ThemeToggle";
import { api, type Account } from "../lib/api";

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
    <div className="border-t border-[var(--border)] p-2">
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
        className={({ isActive }) =>
          clsx(
            "flex h-11 items-center gap-3 rounded-lg px-2 text-sm transition-colors duration-150",
            isActive
              ? "bg-[var(--bg)] text-[var(--fg)]"
              : "text-[var(--fg-muted)] hover:bg-[var(--bg)] hover:text-[var(--fg)]",
          )
        }
      >
        {signedIn ? (
          <span
            aria-hidden
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--wx-partly)] text-xs font-semibold text-white"
          >
            {initialsOf(label)}
          </span>
        ) : (
          <span
            aria-hidden
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg)]"
          >
            <UserRound size={16} className="text-[var(--wx-sun)]" />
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
    <div className="flex h-full min-h-0 bg-[var(--bg)] text-[var(--fg)]">
      <aside
        className={clsx(
          "flex shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-chrome)] transition-[width] duration-200",
          collapsed ? "w-16" : "w-56",
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b border-[var(--border)] px-3">
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:bg-[var(--bg)] hover:text-[var(--fg)]"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          {!collapsed && (
            <div className="flex min-w-0 items-center gap-2">
              <CloudSun size={18} aria-hidden className="shrink-0 text-[var(--wx-partly)]" />
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold tracking-tight">Wegent</div>
                <div className="truncate text-xs text-[var(--fg-muted)]">Iran weather</div>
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
              className={({ isActive }) =>
                clsx(
                  "flex h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-150",
                  isActive
                    ? "bg-[var(--bg)] text-[var(--fg)]"
                    : "text-[var(--fg-muted)] hover:bg-[var(--bg)] hover:text-[var(--fg)]",
                )
              }
            >
              <item.icon size={18} aria-hidden className={item.color} />
              {!collapsed && <span>{item.label}</span>}
            </NavLink>
          ))}
        </nav>

        <AccountEntry collapsed={collapsed} />
        <ThemeToggle collapsed={collapsed} />
      </aside>

      <main className="min-h-0 min-w-0 flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
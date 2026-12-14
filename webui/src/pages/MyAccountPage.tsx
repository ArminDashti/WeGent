import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Check, Copy, KeyRound, Loader2, LogOut, UserRound } from "lucide-react";
import { toast } from "sonner";
import { api, type AccountResponse, type ApiKeySummary } from "../lib/api";

const inputClass =
  "h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--fg)] placeholder:text-[var(--fg-muted)]";
const buttonClass =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[var(--wx-partly)] px-4 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60";

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-chrome)] p-4">
      <div className="text-2xl font-semibold tabular-nums">{value.toLocaleString()}</div>
      <div className="mt-1 text-xs text-[var(--fg-muted)]">{label}</div>
    </div>
  );
}

function fmtDate(iso: string | null) {
  return iso ? new Date(iso).toLocaleString() : "Never";
}

/** Signed-in user's own area: profile, API keys and usage. Guests go to /account. */
export function MyAccountPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState<AccountResponse | null>(null);
  const [keys, setKeys] = useState<ApiKeySummary[]>([]);
  const [keyName, setKeyName] = useState("");
  const [newKey, setNewKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .usage()
      .then((res) => {
        setData(res);
        if (res.account.kind === "user") {
          return api.apiKeys().then((r) => setKeys(r.api_keys));
        }
        return undefined;
      })
      .catch((e) => {
        toast.error("Failed to load your account");
        console.error(e);
      });
  }, []);

  async function onCreateKey(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await api.createApiKey(keyName);
      setNewKey(created.api_key);
      setKeys((prev) => [created, ...prev]);
      setKeyName("");
      toast.success("API key created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create API key");
    } finally {
      setBusy(false);
    }
  }

  async function onRevokeKey(key: ApiKeySummary) {
    if (!window.confirm(`Revoke "${key.name || "Unnamed key"}"? Apps using it will stop working.`)) return;
    try {
      const revoked = await api.revokeApiKey(key.id);
      setKeys((prev) => prev.map((k) => (k.id === revoked.id ? revoked : k)));
      toast.success("API key revoked");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke API key");
    }
  }

  async function copyNewKey() {
    if (!newKey) return;
    try {
      await navigator.clipboard.writeText(newKey);
      toast.success("API key copied");
    } catch {
      toast.error("Copy failed — select the key and copy it manually");
    }
  }

  if (!data) {
    return (
      <div className="w-full p-4 sm:p-6">
        <p className="flex items-center gap-2 text-[var(--fg-muted)]">
          <Loader2 size={16} className="animate-spin" aria-hidden />
          Loading your account…
        </p>
      </div>
    );
  }

  const { account, usage } = data;
  if (account.kind !== "user") {
    return <Navigate to="/account" replace />;
  }

  return (
    <div className="w-full max-w-3xl p-4 sm:p-6">
      <header className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <UserRound size={22} aria-hidden className="text-[var(--wx-partly)]" />
          My account
        </h1>
      </header>

      <section className="mb-6 rounded-lg border border-[var(--border)] bg-[var(--bg-chrome)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-semibold">{account.display_name || account.email}</span>
          <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-xs text-[var(--fg-muted)]">
            {account.is_admin ? "Admin" : "Registered"}
          </span>
        </div>
        <p className="mt-2 text-sm text-[var(--fg-muted)]">
          {account.email} · Member since {new Date(account.created_at).toLocaleDateString()}
        </p>
        <button
          type="button"
          onClick={() =>
            void api.logout().then(() => {
              toast.success("Signed out");
              navigate("/account");
            })
          }
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--border)] px-3 text-sm hover:bg-[var(--bg-hover)]"
        >
          <LogOut size={16} aria-hidden />
          Sign out
        </button>
      </section>

      <section aria-label="API keys" className="mb-6 rounded-lg border border-[var(--border)] bg-[var(--bg-chrome)] p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <KeyRound size={16} aria-hidden className="text-[var(--wx-partly)]" />
          API keys
        </h2>
        <p className="mt-1 text-sm text-[var(--fg-muted)]">
          Send a key as <code className="font-mono text-xs">Authorization: Bearer wegent_…</code> or{" "}
          <code className="font-mono text-xs">X-API-Key: wegent_…</code> to use the API as yourself.
        </p>

        <form onSubmit={onCreateKey} className="mt-3 flex max-w-md gap-2">
          <input
            className={inputClass}
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            placeholder="Key name (optional)"
            maxLength={80}
          />
          <button type="submit" disabled={busy} className={buttonClass + " shrink-0"}>
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
            Create key
          </button>
        </form>

        {newKey ? (
          <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
            <p className="text-xs font-medium text-[var(--fg-muted)]">
              Copy it now — this full key is shown only once.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 break-all font-mono text-xs">{newKey}</code>
              <button
                type="button"
                onClick={() => void copyNewKey()}
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[var(--border)] px-3 text-sm hover:bg-[var(--bg-hover)]"
              >
                <Copy size={14} aria-hidden />
                Copy
              </button>
              <button
                type="button"
                onClick={() => setNewKey(null)}
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[var(--border)] px-3 text-sm hover:bg-[var(--bg-hover)]"
              >
                <Check size={14} aria-hidden />
                Done
              </button>
            </div>
          </div>
        ) : null}

        {keys.length ? (
          <ul className="mt-4 divide-y divide-[var(--border)]">
            {keys.map((key) => {
              const revoked = key.revoked_at != null;
              return (
                <li key={key.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
                  <span className="font-medium">{key.name || "Unnamed key"}</span>
                  <code className="font-mono text-xs text-[var(--fg-muted)]">{key.key_prefix}…</code>
                  <span className={revoked ? "text-[var(--fg-muted)]" : "text-[var(--success)]"}>
                    {revoked ? "Revoked" : "Active"}
                  </span>
                  <span className="text-xs text-[var(--fg-muted)]">
                    Created {fmtDate(key.created_at)} · Last used {fmtDate(key.last_used_at)}
                  </span>
                  {!revoked ? (
                    <button
                      type="button"
                      onClick={() => void onRevokeKey(key)}
                      className="ml-auto inline-flex h-9 items-center rounded-lg border border-[var(--border)] px-3 text-sm hover:bg-[var(--bg-hover)]"
                    >
                      Revoke
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-[var(--fg-muted)]">No API keys yet.</p>
        )}
      </section>

      <section aria-label="Your usage" className="mb-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Total requests" value={usage.total_requests} />
          <Stat label="Total units" value={usage.total_units} />
          <Stat label="Today" value={usage.today_requests} />
          <Stat label="Last 7 days" value={usage.last_7d_requests} />
        </div>
        <p className="mt-2 text-xs text-[var(--fg-muted)]">
          Units weight live provider calls (location lookups and syncs) above cached reads.
        </p>
      </section>

      {usage.by_endpoint.length > 0 ? (
        <section className="mb-6 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-chrome)]">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-[var(--fg-muted)]">
                <th className="px-4 py-3 font-medium">Endpoint</th>
                <th className="px-4 py-3 text-right font-medium">Requests</th>
                <th className="px-4 py-3 text-right font-medium">Units</th>
              </tr>
            </thead>
            <tbody>
              {usage.by_endpoint.map((row) => (
                <tr key={row.endpoint} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--bg-hover)]">
                  <td className="px-4 py-2.5 font-mono text-xs">{row.endpoint}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{row.requests.toLocaleString()}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{row.units.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {usage.recent.length > 0 ? (
        <section className="rounded-lg border border-[var(--border)] bg-[var(--bg-chrome)] p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-semibold">Recent activity</h2>
          <ul className="flex flex-col gap-1.5 text-sm">
            {usage.recent.map((event, i) => (
              <li key={`${event.created_at}-${i}`} className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-mono text-xs text-[var(--fg-muted)]">
                  {new Date(event.created_at).toLocaleString()}
                </span>
                <span className="font-mono text-xs">
                  {event.method} {event.endpoint}
                </span>
                <span className="text-xs text-[var(--fg-muted)]">
                  {event.status_code} · {event.cost_units}u
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="mt-4 text-xs text-[var(--fg-muted)]">
        Looking for sign-in?{" "}
        <Link
          to="/account"
          state={{ backgroundLocation: { pathname: location.pathname, search: location.search, hash: location.hash } }}
          className="underline hover:text-[var(--fg)]"
        >
          Go to Account
        </Link>
      </p>
    </div>
  );
}

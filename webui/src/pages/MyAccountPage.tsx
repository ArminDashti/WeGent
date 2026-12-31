import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Check, Copy, KeyRound, Loader2, LogOut, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api, type AccountResponse, type ApiKeySummary } from "@/lib/api";

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card className="gap-0 p-4">
      <div className="text-2xl font-semibold tabular-nums">{value.toLocaleString()}</div>
      <div className="mt-1 text-xs text-muted-foreground">{label}</div>
    </Card>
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
      toast.error("Copy failed - select the key and copy it manually");
    }
  }

  if (!data) {
    return (
      <div className="w-full max-w-3xl space-y-3 p-4 sm:p-6">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-28 rounded-lg" />
        <Skeleton className="h-44 rounded-lg" />
        <span className="sr-only">Loading your account...</span>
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

      <Card className="mb-6 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-semibold">{account.display_name || account.email}</span>
          <Badge variant="outline">{account.is_admin ? "Admin" : "Registered"}</Badge>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {account.email} - Member since {new Date(account.created_at).toLocaleDateString()}
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-4"
          onClick={() =>
            void api.logout().then(() => {
              toast.success("Signed out");
              navigate("/account");
            })
          }
        >
          <LogOut size={16} aria-hidden />
          Sign out
        </Button>
      </Card>

      <Card className="mb-6 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <KeyRound size={16} aria-hidden className="text-[var(--wx-partly)]" />
          API keys
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Send a key as <code className="font-mono text-xs">Authorization: Bearer wegent_...</code> or{" "}
          <code className="font-mono text-xs">X-API-Key: wegent_...</code> to use the API as yourself.
        </p>

        <form onSubmit={onCreateKey} className="mt-3 flex max-w-md gap-2">
          <Input
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            placeholder="Key name (optional)"
            maxLength={80}
          />
          <Button type="submit" disabled={busy} className="shrink-0">
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
            Create key
          </Button>
        </form>

        {newKey ? (
          <Card className="mt-3 gap-0 bg-background p-3">
            <p className="text-xs font-medium text-muted-foreground">
              Copy it now - this full key is shown only once.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 font-mono text-xs break-all">{newKey}</code>
              <Button type="button" variant="outline" size="sm" onClick={() => void copyNewKey()}>
                <Copy size={14} aria-hidden />
                Copy
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setNewKey(null)}>
                <Check size={14} aria-hidden />
                Done
              </Button>
            </div>
          </Card>
        ) : null}

        {keys.length ? (
          <ul className="mt-4 divide-y divide-border">
            {keys.map((key) => {
              const revoked = key.revoked_at != null;
              return (
                <li key={key.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
                  <span className="font-medium">{key.name || "Unnamed key"}</span>
                  <code className="font-mono text-xs text-muted-foreground">{key.key_prefix}...</code>
                  <Badge variant={revoked ? "outline" : "success"}>
                    {revoked ? "Revoked" : "Active"}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    Created {fmtDate(key.created_at)} - Last used {fmtDate(key.last_used_at)}
                  </span>
                  {!revoked ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void onRevokeKey(key)}
                      className="ml-auto"
                    >
                      Revoke
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No API keys yet.</p>
        )}
      </Card>

      <section aria-label="Your usage" className="mb-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Total requests" value={usage.total_requests} />
          <Stat label="Total units" value={usage.total_units} />
          <Stat label="Today" value={usage.today_requests} />
          <Stat label="Last 7 days" value={usage.last_7d_requests} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Units weight live provider calls (location lookups and syncs) above cached reads.
        </p>
      </section>

      {usage.by_endpoint.length > 0 ? (
        <Card className="mb-6 gap-0 overflow-hidden py-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Endpoint</TableHead>
                <TableHead className="text-right">Requests</TableHead>
                <TableHead className="text-right">Units</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usage.by_endpoint.map((row) => (
                <TableRow key={row.endpoint}>
                  <TableCell className="font-mono text-xs">{row.endpoint}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.requests.toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.units.toLocaleString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      {usage.recent.length > 0 ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>Your latest API calls.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-1.5 text-sm">
              {usage.recent.map((event, i) => (
                <li key={`${event.created_at}-${i}`} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    {new Date(event.created_at).toLocaleString()}
                  </span>
                  <span className="font-mono text-xs">
                    {event.method} {event.endpoint}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {event.status_code} - {event.cost_units}u
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <p className="mt-4 text-xs text-muted-foreground">
        Looking for sign-in?{" "}
        <Link
          to="/account"
          state={{ backgroundLocation: { pathname: location.pathname, search: location.search, hash: location.hash } }}
          className="underline hover:text-foreground"
        >
          Go to Account
        </Link>
      </p>
    </div>
  );
}

import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";

type AuthMode = "login" | "register";

/**
 * Sign-in / sign-up dialog. Rendered (by App) as a modal route over the
 * background page while the URL is /account; signed-in users are sent on
 * to /my-account. Closing (Esc, backdrop, or the X button) calls onClose.
 */
export function AuthModal({ onClose, initialMode = "login" }: { onClose: () => void; initialMode?: AuthMode }) {
  const navigate = useNavigate();
  const [status, setStatus] = useState<"loading" | "guest">("loading");
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .me()
      .then((res) => {
        if (!alive) return;
        if (res.account.kind === "user") {
          navigate("/my-account", { replace: true });
        } else {
          setStatus("guest");
        }
      })
      .catch(() => {
        // API unreachable: still show the form; submitting surfaces the error.
        if (alive) setStatus("guest");
      });
    return () => {
      alive = false;
    };
  }, [navigate]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "register") {
        await api.register({ email, password, display_name: displayName.trim() || undefined });
        toast.success("Account created");
      } else {
        await api.login({ email, password });
        toast.success("Signed in");
      }
      setPassword("");
      navigate("/my-account");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent aria-labelledby="auth-modal-title">
        <DialogHeader>
          <DialogTitle id="auth-modal-title">
            <UserRound size={20} aria-hidden className="text-[var(--wx-partly)]" />
            {mode === "register" ? "Create account" : "Sign in"}
          </DialogTitle>
          <DialogDescription>
            Optional - everything works without an account. Sign in or create one to keep your usage
            and API keys across devices.
          </DialogDescription>
        </DialogHeader>

        {status === "loading" ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" aria-hidden />
            Loading...
          </p>
        ) : (
          <>
            <Tabs value={mode} onValueChange={(value) => setMode(value as AuthMode)}>
              <TabsList aria-label="Account forms">
                <TabsTrigger value="login">Sign in</TabsTrigger>
                <TabsTrigger value="register">Sign up</TabsTrigger>
              </TabsList>
            </Tabs>

            <form onSubmit={onSubmit} className="flex flex-col gap-3">
              {mode === "register" ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="auth-display-name">Display name</Label>
                  <Input
                    id="auth-display-name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Optional"
                    autoComplete="name"
                    autoFocus
                  />
                </div>
              ) : null}
              <div className="grid gap-1.5">
                <Label htmlFor="auth-email">Email</Label>
                <Input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  autoFocus={mode === "login"}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="auth-password">Password</Label>
                <Input
                  id="auth-password"
                  type="password"
                  required
                  minLength={mode === "register" ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "register" ? "8+ characters" : "Your password"}
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                />
              </div>
              <Button type="submit" size="lg" disabled={busy} className="mt-1 w-full">
                {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
                {mode === "register" ? "Create account" : "Sign in"}
              </Button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { api } from "../lib/api";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";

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
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader className="pr-8">
          <DialogTitle className="flex items-center gap-2">
            <UserRound size={18} aria-hidden className="text-[var(--wx-partly)]" />
            {mode === "register" ? "Create account" : "Sign in"}
          </DialogTitle>
          <DialogDescription>
            Optional — everything works without an account. Sign in or create one to keep your usage and API keys
            across devices.
          </DialogDescription>
        </DialogHeader>

        {status === "loading" ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" aria-hidden />
            Loading…
          </p>
        ) : (
          <Tabs value={mode} onValueChange={(value) => setMode(value as AuthMode)}>
            <TabsList className="w-full">
              <TabsTrigger value="login">Sign in</TabsTrigger>
              <TabsTrigger value="register">Sign up</TabsTrigger>
            </TabsList>
            {(["login", "register"] as const).map((tab) => (
              <TabsContent key={tab} value={tab}>
                <form onSubmit={onSubmit} className="flex flex-col gap-3">
                  {tab === "register" ? (
                    <div className="flex flex-col gap-1.5">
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
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`auth-email-${tab}`}>Email</Label>
                    <Input
                      id={`auth-email-${tab}`}
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      autoFocus={tab === "login"}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`auth-password-${tab}`}>Password</Label>
                    <Input
                      id={`auth-password-${tab}`}
                      type="password"
                      required
                      minLength={tab === "register" ? 8 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tab === "register" ? "At least 8 characters" : "Your password"}
                      autoComplete={tab === "register" ? "new-password" : "current-password"}
                    />
                  </div>
                  <Button type="submit" disabled={busy} className="mt-1 w-full">
                    {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
                    {tab === "register" ? "Create account" : "Sign in"}
                  </Button>
                </form>
              </TabsContent>
            ))}
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

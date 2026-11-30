"use client";

import { LogIn, WifiOff } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { safeNextPath } from "@/lib/roles";

export function LoginForm() {
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [online, setOnline] = useState(true);

  // Returning via the back/forward cache restores the old DOM; never show a stale "pending".
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);

    const { error } = await authClient.signIn.username({
      username: String(form.get("username") ?? "")
        .trim()
        .toLowerCase(),
      password: String(form.get("password") ?? ""),
      rememberMe: true,
    });

    if (error) {
      setPending(false);
      if (error.status === 429) {
        setError("Terlalu banyak percobaan. Tunggu 1 menit, lalu coba lagi.");
      } else if (error.status === 403) {
        setError(error.message ?? "Akun Anda dinonaktifkan.");
      } else {
        setError("Username atau kata sandi salah.");
      }
      return;
    }

    // Full page load, not a client navigation: Next keeps previously visited routes
    // (and their React state) alive, so a soft navigation could replay a stale
    // logged-out redirect or show this form still "pending". A hard load starts clean.
    // /app picks the right home for the user's role; `next` returns them where they were.
    window.location.replace(safeNextPath(searchParams.get("next")) ?? "/app");
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-5" noValidate>
      {!online && (
        <p className="flex items-center gap-2 rounded-md border-2 border-ink bg-secondary p-3 text-sm font-medium">
          <WifiOff aria-hidden className="size-4 shrink-0" />
          Masuk butuh koneksi internet. Setelah masuk, pencatatan tetap bisa
          dipakai tanpa sinyal.
        </p>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="username" className="text-base">
          Username
        </Label>
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          aria-invalid={Boolean(error) || undefined}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password" className="text-base">
          Kata sandi
        </Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={Boolean(error) || undefined}
        />
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-md border-2 border-ink bg-destructive/15 p-3 text-sm font-medium text-destructive-text"
        >
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending || !online}>
        <LogIn aria-hidden />
        {pending ? "Memproses…" : "Masuk"}
      </Button>
      <p className="text-sm text-muted-foreground">
        Lupa kata sandi? Hubungi admin untuk mengatur ulang.
      </p>
    </form>
  );
}

"use client";

import { KeyRound } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

export function ChangePasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const currentPassword = String(form.get("currentPassword") ?? "");
    const newPassword = String(form.get("newPassword") ?? "");
    const confirm = String(form.get("confirm") ?? "");

    setError(null);
    if (newPassword.length < 8) {
      setError("Kata sandi baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirm) {
      setError("Konfirmasi kata sandi tidak sama.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Kata sandi baru harus berbeda dari yang lama.");
      return;
    }

    setPending(true);
    const { error } = await authClient.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    });
    setPending(false);

    if (error) {
      setError(
        error.status === 429
          ? "Terlalu banyak percobaan. Tunggu 1 menit."
          : "Kata sandi lama salah.",
      );
      return;
    }
    formElement.reset();
    toast.success("Kata sandi diganti. Perangkat lain sudah dikeluarkan.");
  }

  return (
    <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-4" noValidate>
      <Field
        id="currentPassword"
        label="Kata sandi lama"
        autoComplete="current-password"
      />
      <Field
        id="newPassword"
        label="Kata sandi baru"
        autoComplete="new-password"
      />
      <Field
        id="confirm"
        label="Ulangi kata sandi baru"
        autoComplete="new-password"
      />
      {error && (
        <p
          role="alert"
          className="rounded-md border-2 border-ink bg-destructive/15 p-3 text-sm font-medium text-destructive-text"
        >
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="self-start">
        <KeyRound aria-hidden />
        {pending ? "Menyimpan…" : "Simpan kata sandi"}
      </Button>
    </form>
  );
}

function Field({
  id,
  label,
  autoComplete,
}: {
  id: string;
  label: string;
  autoComplete: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={id}
        type="password"
        autoComplete={autoComplete}
        required
      />
    </div>
  );
}

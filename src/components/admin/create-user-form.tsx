"use client";

import { UserPlus } from "lucide-react";
import { useActionState, useCallback, useRef } from "react";
import { createUserAction } from "@/app/app/admin/pengguna/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FACILITY_ROLES, ROLE_LABEL } from "@/lib/roles";
import { selectClass, useActionToast } from "./use-action-toast";

type Facility = { id: string; code: string; name: string };

export function CreateUserForm({ facilities }: { facilities: Facility[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(createUserAction, null);
  const reset = useCallback(() => formRef.current?.reset(), []);
  useActionToast(state, reset);

  return (
    <form ref={formRef} action={action} className="mt-5 flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="new-name">Nama lengkap</Label>
        <Input id="new-name" name="name" required autoComplete="off" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="new-username">Username</Label>
        <Input
          id="new-username"
          name="username"
          required
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          placeholder="mis. budi.petugas"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="new-password">Kata sandi awal</Label>
        <Input
          id="new-password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
        />
        <p className="text-xs text-muted-foreground">
          Minimal 8 karakter. Minta pengguna menggantinya setelah masuk.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="new-facility">TPS 3R</Label>
        <select
          id="new-facility"
          name="facilityId"
          className={selectClass}
          defaultValue={facilities.length === 1 ? facilities[0].id : ""}
        >
          <option value="">— tidak ada —</option>
          {facilities.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} ({f.code})
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="new-role">Peran</Label>
        <select
          id="new-role"
          name="role"
          className={selectClass}
          defaultValue="petugas"
        >
          <option value="">— tidak ada —</option>
          {FACILITY_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
      </div>
      <label className="flex items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          name="isAdmin"
          className="size-5 accent-[var(--ink)]"
        />
        Admin (tim teknis): boleh mengelola pengguna
      </label>
      <Button type="submit" disabled={pending}>
        <UserPlus aria-hidden />
        {pending ? "Membuat…" : "Buat akun"}
      </Button>
    </form>
  );
}

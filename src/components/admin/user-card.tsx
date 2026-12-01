"use client";

import { KeyRound, Power, Save, Shield } from "lucide-react";
import { useActionState, useCallback, useRef } from "react";
import {
  deleteUserAction,
  resetPasswordAction,
  setActiveAction,
  setAdminAction,
  setMembershipAction,
} from "@/app/app/admin/pengguna/actions";
import { DeleteButton } from "@/components/delete-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { FACILITY_ROLES, type FacilityRole, ROLE_LABEL } from "@/lib/roles";
import { useActionToast } from "./use-action-toast";

type Facility = { id: string; code: string; name: string };

export type AdminUserView = {
  id: string;
  name: string;
  username: string;
  isAdmin: boolean;
  banned: boolean;
  roles: Record<string, FacilityRole>;
};

export function UserCard({
  user,
  facilities,
  isSelf,
}: {
  user: AdminUserView;
  facilities: Facility[];
  isSelf: boolean;
}) {
  return (
    <article
      className={`rounded-md border-3 border-ink p-5 shadow-brutal ${user.banned ? "bg-muted" : "bg-card"}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p
            className={`font-heading text-lg font-bold ${user.banned ? "line-through" : ""}`}
          >
            {user.name}
            {isSelf && <span className="ml-2 text-sm font-normal">(Anda)</span>}
          </p>
          <p className="font-mono text-sm text-muted-foreground">
            @{user.username}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user.isAdmin && <Tag className="bg-accent">Admin</Tag>}
          {user.banned ? (
            <Tag className="bg-destructive">Nonaktif</Tag>
          ) : (
            <Tag className="bg-primary">Aktif</Tag>
          )}
        </div>
      </header>

      <div className="mt-4 flex flex-col gap-3">
        {facilities.map((f) => (
          <MembershipForm
            key={f.id}
            userId={user.id}
            facility={f}
            current={user.roles[f.id]}
          />
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3 border-t-2 border-ink pt-4">
        <ResetPasswordForm userId={user.id} />
        {!isSelf && <ActiveForm userId={user.id} banned={user.banned} />}
        {!isSelf && <AdminForm userId={user.id} isAdmin={user.isAdmin} />}
        {!isSelf && (
          <DeleteButton
            action={deleteUserAction}
            fields={{ userId: user.id }}
            itemName={`akun ${user.name}`}
            label="Hapus akun"
          />
        )}
      </div>
    </article>
  );
}

function Tag({
  children,
  className,
}: {
  children: React.ReactNode;
  className: string;
}) {
  return (
    <span
      className={`border-2 border-ink px-2 py-0.5 text-xs font-bold uppercase ${className}`}
    >
      {children}
    </span>
  );
}

function MembershipForm({
  userId,
  facility,
  current,
}: {
  userId: string;
  facility: Facility;
  current?: FacilityRole;
}) {
  const [state, action, pending] = useActionState(setMembershipAction, null);
  useActionToast(state);
  const id = `role-${userId}-${facility.id}`;
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="facilityId" value={facility.id} />
      <div className="flex min-w-56 flex-1 flex-col gap-1">
        <Label htmlFor={id} className="text-xs">
          Peran di {facility.name}
        </Label>
        <NativeSelect id={id} name="role" defaultValue={current ?? "none"}>
          <NativeSelectOption value="none">
            — tidak ada akses —
          </NativeSelectOption>
          {FACILITY_ROLES.map((r) => (
            <NativeSelectOption key={r} value={r}>
              {ROLE_LABEL[r]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <Button type="submit" variant="neutral" disabled={pending}>
        <Save aria-hidden /> Simpan
      </Button>
    </form>
  );
}

function ResetPasswordForm({ userId }: { userId: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(resetPasswordAction, null);
  const reset = useCallback(() => formRef.current?.reset(), []);
  useActionToast(state, reset);
  const id = `pw-${userId}`;
  return (
    <form
      ref={formRef}
      action={action}
      className="flex flex-1 flex-wrap items-end gap-3"
    >
      <input type="hidden" name="userId" value={userId} />
      <div className="flex min-w-48 flex-1 flex-col gap-1">
        <Label htmlFor={id} className="text-xs">
          Kata sandi baru
        </Label>
        <Input
          id={id}
          name="newPassword"
          type="password"
          minLength={8}
          required
          autoComplete="new-password"
        />
      </div>
      <Button type="submit" variant="secondary" disabled={pending}>
        <KeyRound aria-hidden /> Atur ulang
      </Button>
    </form>
  );
}

function ActiveForm({ userId, banned }: { userId: string; banned: boolean }) {
  const [state, action, pending] = useActionState(setActiveAction, null);
  useActionToast(state);
  return (
    <form action={action}>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="active" value={banned ? "true" : "false"} />
      <Button
        type="submit"
        variant={banned ? "default" : "destructive"}
        disabled={pending}
      >
        <Power aria-hidden /> {banned ? "Aktifkan" : "Nonaktifkan"}
      </Button>
    </form>
  );
}

function AdminForm({ userId, isAdmin }: { userId: string; isAdmin: boolean }) {
  const [state, action, pending] = useActionState(setAdminAction, null);
  useActionToast(state);
  return (
    <form action={action}>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="isAdmin" value={isAdmin ? "false" : "true"} />
      <Button type="submit" variant="neutral" disabled={pending}>
        <Shield aria-hidden /> {isAdmin ? "Cabut admin" : "Jadikan admin"}
      </Button>
    </form>
  );
}

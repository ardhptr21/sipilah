import type { Metadata } from "next";
import { Suspense } from "react";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { PageTitle } from "@/components/auth/page-title";
import { AccountCardSkeleton } from "@/components/skeletons";
import { DeviceStatusCard } from "@/components/sync/device-status";
import { ROLE_LABEL } from "@/lib/roles";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Pengaturan akun" };

export default function SettingsPage() {
  return (
    <>
      <PageTitle title="Pengaturan akun" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Suspense fallback={<AccountCardSkeleton />}>
          <AccountCard />
        </Suspense>
        <section className="rounded-md border-3 border-ink bg-card p-6 shadow-brutal">
          <h2 className="text-xl">Ganti kata sandi</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Minimal 8 karakter. Perangkat lain akan dikeluarkan.
          </p>
          <ChangePasswordForm />
        </section>
        <Suspense fallback={<AccountCardSkeleton />}>
          <DeviceCard />
        </Suspense>
      </div>
    </>
  );
}

async function AccountCard() {
  const user = await requireUser("/app/pengaturan");
  return (
    <section className="rounded-md border-3 border-ink bg-card p-6 shadow-brutal">
      <h2 className="text-xl">Akun</h2>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
        <dt className="font-bold">Nama</dt>
        <dd>{user.name}</dd>
        <dt className="font-bold">Username</dt>
        <dd className="font-mono">@{user.username}</dd>
        <dt className="font-bold">Peran</dt>
        <dd className="flex flex-col gap-1">
          {user.isAdmin && <span>Admin (tim teknis)</span>}
          {user.memberships.length === 0 && !user.isAdmin && (
            <span className="text-muted-foreground">Belum ada</span>
          )}
          {user.memberships.map((m) => (
            <span key={m.facilityId}>
              {ROLE_LABEL[m.role]} — {m.facilityName}
            </span>
          ))}
        </dd>
      </dl>
    </section>
  );
}

async function DeviceCard() {
  const user = await requireUser("/app/pengaturan");
  return <DeviceStatusCard userId={user.id} />;
}

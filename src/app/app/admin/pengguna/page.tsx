import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CreateUserForm } from "@/components/admin/create-user-form";
import { UserCard } from "@/components/admin/user-card";
import { PageTitle } from "@/components/auth/page-title";
import { UsersPageSkeleton } from "@/components/skeletons";
import type { FacilityRole } from "@/lib/roles";
import { requireAdmin } from "@/server/auth/session";
import { db } from "@/server/db";
import { facility, membership, user } from "@/server/db/schema";

export const metadata: Metadata = { title: "Kelola pengguna" };

export default function UsersPage() {
  return (
    <>
      <PageTitle
        title="Kelola pengguna"
        description="Buat akun, atur peran per TPS 3R, nonaktifkan atau hapus akun (hanya yang belum pernah mencatat), dan atur ulang kata sandi. Tidak ada pendaftaran mandiri."
      />
      <Suspense fallback={<UsersPageSkeleton />}>
        <Users />
      </Suspense>
    </>
  );
}

async function Users() {
  const admin = await requireAdmin();

  const [users, memberships, facilities] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
        banned: user.banned,
      })
      .from(user)
      .orderBy(asc(user.name)),
    db
      .select({
        userId: membership.userId,
        facilityId: membership.facilityId,
        role: membership.role,
      })
      .from(membership)
      .where(eq(membership.active, true)),
    db
      .select({ id: facility.id, code: facility.code, name: facility.name })
      .from(facility)
      .where(eq(facility.active, true))
      .orderBy(asc(facility.name)),
  ]);

  const rolesByUser = new Map<string, Record<string, FacilityRole>>();
  for (const m of memberships) {
    const entry = rolesByUser.get(m.userId) ?? {};
    entry[m.facilityId] = m.role;
    rolesByUser.set(m.userId, entry);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,380px)_1fr]">
      <section className="h-fit rounded-md border-3 border-ink bg-card p-6 shadow-brutal">
        <h2 className="text-xl">Akun baru</h2>
        {facilities.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Belum ada TPS 3R aktif. Jalankan <code>bun run db:seed</code>.
          </p>
        ) : (
          <CreateUserForm facilities={facilities} />
        )}
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="text-xl">
          Pengguna <span className="font-mono text-base">({users.length})</span>
        </h2>
        {users.map((u) => (
          <UserCard
            key={u.id}
            user={{
              id: u.id,
              name: u.name,
              username: u.username ?? "",
              isAdmin: u.role === "admin",
              banned: u.banned,
              roles: rolesByUser.get(u.id) ?? {},
            }}
            facilities={facilities}
            isSelf={u.id === admin.id}
          />
        ))}
      </section>
    </div>
  );
}

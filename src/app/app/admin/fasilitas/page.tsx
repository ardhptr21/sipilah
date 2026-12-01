import { asc, count, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import {
  CreateFacilityForm,
  FacilityCard,
} from "@/components/admin/facility-forms";
import { PageTitle } from "@/components/auth/page-title";
import { UsersPageSkeleton } from "@/components/skeletons";
import { requireAdmin } from "@/server/auth/session";
import { db } from "@/server/db";
import { facility, membership } from "@/server/db/schema";

export const metadata: Metadata = { title: "Kelola TPS 3R" };

export default function FacilitiesPage() {
  return (
    <>
      <PageTitle
        title="Kelola TPS 3R"
        description="Tambah dan ubah data TPS 3R. TPS 3R yang masih kosong bisa dihapus; yang sudah punya anggota atau catatan dinonaktifkan agar riwayatnya tetap utuh."
      />
      <Suspense fallback={<UsersPageSkeleton />}>
        <Facilities />
      </Suspense>
    </>
  );
}

async function Facilities() {
  await requireAdmin();
  const [rows, members] = await Promise.all([
    db
      .select({
        id: facility.id,
        code: facility.code,
        name: facility.name,
        kelurahan: facility.kelurahan,
        address: facility.address,
        active: facility.active,
      })
      .from(facility)
      .orderBy(asc(facility.name)),
    db
      .select({ facilityId: membership.facilityId, n: count() })
      .from(membership)
      .where(eq(membership.active, true))
      .groupBy(membership.facilityId),
  ]);
  const memberCount = new Map(members.map((m) => [m.facilityId, m.n]));
  const sorted = [...rows].sort((a, b) => Number(b.active) - Number(a.active));

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,380px)_1fr]">
      <section className="h-fit rounded-md border-3 border-ink bg-card p-6 shadow-brutal">
        <h2 className="text-xl">TPS 3R baru</h2>
        <CreateFacilityForm />
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="text-xl">
          TPS 3R <span className="font-mono text-base">({rows.length})</span>
        </h2>
        {sorted.map((f) => (
          <FacilityCard
            key={f.id}
            facility={{ ...f, members: memberCount.get(f.id) ?? 0 }}
          />
        ))}
      </section>
    </div>
  );
}

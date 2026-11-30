import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import {
  ResidueForm,
  ResidueFormSkeleton,
} from "@/components/capture/residue-form";
import { RECORDER_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Residu ke TPA" };

export default function ResiduPage() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageTitle
        title="Residu ke TPA"
        description="Catat residu yang diangkut keluar. Stok residu berkurang sekali saat disimpan; konfirmasi dari TPA dicatat terpisah."
      />
      <Suspense fallback={<ResidueFormSkeleton />}>
        <Residu />
      </Suspense>
    </div>
  );
}

async function Residu() {
  const user = await requireRole(RECORDER_ROLES);
  const facilities = user.memberships
    .filter((m) => (RECORDER_ROLES as readonly string[]).includes(m.role))
    .map((m) => ({ id: m.facilityId, name: m.facilityName }));
  return <ResidueForm userId={user.id} facilities={facilities} />;
}

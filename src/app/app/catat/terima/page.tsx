import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import {
  IntakeForm,
  IntakeFormSkeleton,
} from "@/components/capture/intake-form";
import { RECORDER_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Terima sampah" };

export default function TerimaPage() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageTitle
        title="Terima sampah"
        description="Timbang muatan, pilih kategori dan wilayah, lalu simpan. Tersimpan di perangkat dulu, terkirim otomatis saat ada sinyal."
      />
      <Suspense fallback={<IntakeFormSkeleton />}>
        <Terima />
      </Suspense>
    </div>
  );
}

async function Terima() {
  const user = await requireRole(RECORDER_ROLES);
  const facilities = user.memberships
    .filter((m) => (RECORDER_ROLES as readonly string[]).includes(m.role))
    .map((m) => ({ id: m.facilityId, name: m.facilityName }));
  return <IntakeForm userId={user.id} facilities={facilities} />;
}

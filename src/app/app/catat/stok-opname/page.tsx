import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import { CaptureFormSkeleton } from "@/components/capture/form-parts";
import { StockCountForm } from "@/components/capture/stock-forms";
import { RECORDER_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Stok opname" };

export default function StokOpnamePage() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageTitle
        title="Stok opname"
        description="Catat stok fisik semua kelompok: bahan, dalam proses, produk, dan residu. Dipakai sebagai titik awal dan akhir neraca massa."
      />
      <Suspense fallback={<CaptureFormSkeleton />}>
        <StokOpname />
      </Suspense>
    </div>
  );
}

async function StokOpname() {
  const user = await requireRole(RECORDER_ROLES);
  const facilities = user.memberships
    .filter((m) => (RECORDER_ROLES as readonly string[]).includes(m.role))
    .map((m) => ({ id: m.facilityId, name: m.facilityName }));
  return <StockCountForm userId={user.id} facilities={facilities} />;
}

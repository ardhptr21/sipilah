import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import {
  DistributionForm,
  DistributionFormSkeleton,
} from "@/components/capture/distribution-form";
import { RECORDER_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Salurkan produk" };

export default function SalurPage() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageTitle
        title="Salurkan produk"
        description="Catat produk yang diserahkan ke pengepul atau bank sampah. Stok produk berkurang sekali saat disimpan; konfirmasi penerima dicatat di Konfirmasi."
      />
      <Suspense fallback={<DistributionFormSkeleton />}>
        <Salur />
      </Suspense>
    </div>
  );
}

async function Salur() {
  const user = await requireRole(RECORDER_ROLES);
  const facilities = user.memberships
    .filter((m) => (RECORDER_ROLES as readonly string[]).includes(m.role))
    .map((m) => ({ id: m.facilityId, name: m.facilityName }));
  return <DistributionForm userId={user.id} facilities={facilities} />;
}

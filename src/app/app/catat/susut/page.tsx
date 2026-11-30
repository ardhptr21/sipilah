import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import { CaptureFormSkeleton } from "@/components/capture/form-parts";
import { LossForm } from "@/components/capture/stock-forms";
import { RECORDER_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Catat susut" };

export default function SusutPage() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageTitle
        title="Catat susut"
        description="Susut di luar batch, mis. tumpah atau rusak. Selalu dengan alasan; susut tidak pernah diisi otomatis."
      />
      <Suspense fallback={<CaptureFormSkeleton />}>
        <Susut />
      </Suspense>
    </div>
  );
}

async function Susut() {
  const user = await requireRole(RECORDER_ROLES);
  const facilities = user.memberships
    .filter((m) => (RECORDER_ROLES as readonly string[]).includes(m.role))
    .map((m) => ({ id: m.facilityId, name: m.facilityName }));
  return <LossForm userId={user.id} facilities={facilities} />;
}

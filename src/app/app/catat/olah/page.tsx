import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import { BatchWorkspace } from "@/components/capture/batch-workspace";
import { CaptureFormSkeleton } from "@/components/capture/form-parts";
import { RECORDER_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Olah sampah" };

export default function OlahPage() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageTitle
        title="Olah sampah"
        description="Mulai batch dari bahan yang ada, lalu selesaikan dengan hasil produk, residu, dan susut. Batch boleh berjalan beberapa hari."
      />
      <Suspense fallback={<CaptureFormSkeleton />}>
        <Olah />
      </Suspense>
    </div>
  );
}

async function Olah() {
  const user = await requireRole(RECORDER_ROLES);
  const facilities = user.memberships
    .filter((m) => (RECORDER_ROLES as readonly string[]).includes(m.role))
    .map((m) => ({ id: m.facilityId, name: m.facilityName }));
  return <BatchWorkspace userId={user.id} facilities={facilities} />;
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import { CaptureFormSkeleton } from "@/components/capture/form-parts";
import { IssueForm } from "@/components/capture/issue-form";
import { RECORDER_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Lapor kendala" };

export default function KendalaReportPage() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageTitle
        title="Lapor kendala"
        description="Laporkan masalah operasional: mesin, timbangan, listrik, armada, dan lainnya. Bisa tanpa sinyal; PJ menindaklanjuti dan menutupnya dengan tindakan dan tanggal."
      />
      <Suspense fallback={<CaptureFormSkeleton />}>
        <Kendala />
      </Suspense>
    </div>
  );
}

async function Kendala() {
  const user = await requireRole(RECORDER_ROLES);
  const facilities = user.memberships
    .filter((m) => (RECORDER_ROLES as readonly string[]).includes(m.role))
    .map((m) => ({ id: m.facilityId, name: m.facilityName }));
  return <IssueForm userId={user.id} facilities={facilities} />;
}

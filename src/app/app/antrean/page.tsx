import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import { FacilityCardsSkeleton } from "@/components/skeletons";
import { QueueList } from "@/components/sync/queue-list";
import { RECORDER_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Antrean sinkron" };

export default function AntreanPage() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageTitle
        title="Antrean sinkron"
        description="Catatan di perangkat ini dan statusnya di server. Yang belum terkirim akan dikirim otomatis saat ada sinyal."
      />
      <Suspense fallback={<FacilityCardsSkeleton />}>
        <Antrean />
      </Suspense>
    </div>
  );
}

async function Antrean() {
  const user = await requireRole(RECORDER_ROLES);
  return <QueueList userId={user.id} />;
}

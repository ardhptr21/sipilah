import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import { FacilityCardsSkeleton } from "@/components/skeletons";
import { MONITOR_ROLES, ROLE_LABEL } from "@/lib/roles";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Ringkasan" };

export default function RingkasanPage() {
  return (
    <Suspense fallback={<FacilityCardsSkeleton />}>
      <Ringkasan />
    </Suspense>
  );
}

async function Ringkasan() {
  const user = await requireRole(MONITOR_ROLES);
  const scoped = user.memberships.filter((m) =>
    (MONITOR_ROLES as readonly string[]).includes(m.role),
  );
  return (
    <>
      <PageTitle
        title="Ringkasan"
        description="Dashboard neraca massa, residu, dan kendala menyusul di fase berikutnya."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {scoped.map((m) => (
          <div
            key={m.facilityId}
            className="rounded-md border-3 border-ink bg-card p-5 shadow-brutal"
          >
            <p className="font-mono text-xs text-muted-foreground">
              {m.facilityCode}
            </p>
            <p className="font-heading text-xl font-bold">{m.facilityName}</p>
            <p className="mt-2 inline-block border-2 border-ink bg-accent px-2 py-0.5 text-xs font-bold uppercase">
              {ROLE_LABEL[m.role]}
            </p>
          </div>
        ))}
      </div>
    </>
  );
}

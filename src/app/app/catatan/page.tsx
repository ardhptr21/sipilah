import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import { CorrectionDialog } from "@/components/records/correction-dialog";
import {
  type RecordItemData,
  RecordText,
  StatusBadge,
} from "@/components/records/record-item";
import { FacilityCardsSkeleton } from "@/components/skeletons";
import { formatDateTime } from "@/lib/format";
import { FIELD_LABEL, formatValue } from "@/lib/record-values";
import {
  CORRECTION_STATUS_LABEL,
  type CorrectableType,
  isCorrectable,
  RECORD_LABEL,
  RECORD_TYPES,
  type RecordType,
} from "@/lib/records";
import { RECORDER_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth/session";
import { db } from "@/server/db";
import { correctionRequest, wasteCategory } from "@/server/db/schema";
import { listRecords } from "@/server/records/list";

export const metadata: Metadata = { title: "Catatan saya" };

const LOOKBACK_DAYS = 31;

export default function CatatanPage() {
  return (
    <>
      <PageTitle
        title="Catatan saya"
        description="Status catatan yang sudah sampai di server. Salah angka? Ajukan koreksi; PJ yang memutuskan dan riwayatnya tetap tersimpan."
      />
      <Suspense fallback={<FacilityCardsSkeleton />}>
        <Catatan />
      </Suspense>
    </>
  );
}

async function Catatan() {
  const user = await requireRole(RECORDER_ROLES);
  const facilityIds = user.memberships
    .filter((m) => (RECORDER_ROLES as readonly string[]).includes(m.role))
    .map((m) => m.facilityId);
  const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);

  const [rows, requests, categories] = await Promise.all([
    listRecords(db, {
      facilityIds,
      types: [...RECORD_TYPES],
      recordedBy: user.id,
      since,
      limit: 200,
    }),
    db
      .select()
      .from(correctionRequest)
      .where(
        and(
          eq(correctionRequest.requestedBy, user.id),
          inArray(correctionRequest.facilityId, facilityIds),
        ),
      )
      .orderBy(desc(correctionRequest.createdAt))
      .limit(50),
    db
      .select({ id: wasteCategory.id, name: wasteCategory.name })
      .from(wasteCategory)
      .where(eq(wasteCategory.active, true))
      .orderBy(asc(wasteCategory.sort)),
  ]);
  const names = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const awaiting = new Set(
    requests.filter((r) => r.status === "menunggu").map((r) => r.entityId),
  );
  const summaries = new Map(rows.map((r) => [r.id, r.summary]));

  return (
    <div className="flex flex-col gap-8">
      {requests.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl">Koreksi yang saya ajukan</h2>
          <ul className="flex flex-col gap-2">
            {requests.map((r) => (
              <li
                key={r.id}
                data-testid="my-correction"
                className="rounded-md border-2 border-ink bg-white p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-heading font-bold">
                    {RECORD_LABEL[r.entityType as RecordType]} ·{" "}
                    {summaries.get(r.entityId) ?? "catatan lama"}
                  </p>
                  <span className="border-2 border-ink bg-secondary px-2 py-0.5 text-xs font-bold uppercase">
                    {CORRECTION_STATUS_LABEL[r.status]}
                  </span>
                </div>
                <p className="text-sm">
                  {Object.entries(r.proposed as Record<string, unknown>)
                    .map(
                      ([k, v]) =>
                        `${FIELD_LABEL[k] ?? k}: ${formatValue(k, v, names)}`,
                    )
                    .join(" · ")}
                </p>
                <p className="font-mono text-xs text-muted-foreground">
                  {formatDateTime(r.createdAt)} · {r.reason}
                  {r.decisionNote && ` · keputusan: ${r.decisionNote}`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-xl">
          Catatan {LOOKBACK_DAYS} hari terakhir ({rows.length})
        </h2>
        {rows.length === 0 ? (
          <p className="rounded-md border-2 border-dashed border-ink/40 p-6 text-center text-muted-foreground">
            Belum ada catatan di server. Catatan yang masih di perangkat ada di
            Antrean.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map((r) => {
              const item: RecordItemData = {
                ...r,
                occurredAt: r.occurredAt.toISOString(),
              };
              const correctable =
                isCorrectable(r.type) &&
                r.validationStatus !== "dibatalkan" &&
                !awaiting.has(r.id);
              return (
                <li
                  key={`${r.type}:${r.id}`}
                  data-testid="my-record"
                  className="flex flex-wrap items-start gap-3 rounded-md border-2 border-ink bg-white p-3"
                >
                  <RecordText item={item} />
                  <div className="flex flex-col items-end gap-2">
                    <StatusBadge status={r.validationStatus} />
                    {awaiting.has(r.id) && (
                      <span className="text-xs font-bold">
                        Koreksi menunggu
                      </span>
                    )}
                    {correctable && (
                      <CorrectionDialog
                        item={
                          item as RecordItemData & { type: CorrectableType }
                        }
                        categories={categories}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

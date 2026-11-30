import { cn } from "cn";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import {
  type CorrectionItem,
  CorrectionReview,
} from "@/components/records/correction-review";
import type { RecordItemData } from "@/components/records/record-item";
import { ValidationList } from "@/components/records/validation-list";
import { UsersPageSkeleton } from "@/components/skeletons";
import {
  type CorrectableType,
  RECORD_LABEL,
  RECORD_TYPES,
  type RecordType,
  VALIDATION_LABEL,
  VALIDATION_STATUSES,
  type ValidationStatus,
} from "@/lib/records";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import {
  correctionRequest,
  facility,
  user as userTable,
  wasteCategory,
} from "@/server/db/schema";
import { currentValues } from "@/server/records/corrections";
import { listRecords, pendingCounts } from "@/server/records/list";

export const metadata: Metadata = { title: "Validasi" };

const LOOKBACK_DAYS = 62;

export default function ValidasiPage({
  searchParams,
}: PageProps<"/app/validasi">) {
  return (
    <>
      <PageTitle
        title="Validasi"
        description="Hanya catatan tervalidasi yang dihitung di neraca dan laporan. Periksa, validasi sekaligus, atau tolak/batalkan dengan alasan. Semua perubahan tercatat di jejak audit."
      />
      <Suspense fallback={<UsersPageSkeleton />}>
        <Validasi searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function managedFacilityIds() {
  const user = await requireUser("/app/validasi");
  if (user.isAdmin) {
    const all = await db.select({ id: facility.id }).from(facility);
    return { user, facilityIds: all.map((f) => f.id) };
  }
  const facilityIds = user.memberships
    .filter((m) => m.role === "penanggung_jawab")
    .map((m) => m.facilityId);
  if (facilityIds.length === 0) forbidden();
  return { user, facilityIds };
}

async function Validasi({
  searchParams,
}: {
  searchParams: PageProps<"/app/validasi">["searchParams"];
}) {
  const { facilityIds } = await managedFacilityIds();
  const params = await searchParams;
  const jenis = String(params.jenis ?? "semua");
  const type = (RECORD_TYPES as readonly string[]).includes(jenis)
    ? (jenis as RecordType)
    : null;
  const statusParam = String(params.status ?? "menunggu_validasi");
  const status = (VALIDATION_STATUSES as readonly string[]).includes(
    statusParam,
  )
    ? (statusParam as ValidationStatus)
    : "menunggu_validasi";

  const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
  const [counts, rows, corrections] = await Promise.all([
    pendingCounts(db, facilityIds),
    listRecords(db, {
      facilityIds,
      types: type ? [type] : [...RECORD_TYPES],
      statuses: [status],
      since,
      limit: 300,
    }),
    loadCorrections(facilityIds),
  ]);
  const totalPending = Object.values(counts).reduce((a, b) => a + b, 0);

  const items: RecordItemData[] = rows.map((r) => ({
    ...r,
    occurredAt: r.occurredAt.toISOString(),
  }));

  const href = (next: { jenis?: string; status?: string }) => {
    const q = new URLSearchParams({
      jenis: next.jenis ?? jenis,
      status: next.status ?? status,
    });
    return `/app/validasi?${q}`;
  };

  return (
    <div className="flex flex-col gap-8">
      {corrections.items.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl">
            Permintaan koreksi ({corrections.items.length})
          </h2>
          <CorrectionReview
            items={corrections.items}
            names={corrections.names}
          />
        </section>
      )}

      <section className="flex flex-col gap-4">
        <h2 className="text-xl">Catatan</h2>
        <nav aria-label="Jenis catatan" className="flex flex-wrap gap-2">
          {[
            ["semua", "Semua", totalPending] as const,
            ...RECORD_TYPES.map(
              (t) => [t, RECORD_LABEL[t], counts[t] ?? 0] as const,
            ),
          ].map(([key, label, count]) => (
            <Link
              key={key}
              href={href({ jenis: key })}
              aria-current={
                jenis === key || (!type && key === "semua") ? "page" : undefined
              }
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-md border-2 border-ink px-3 text-sm font-bold",
                jenis === key || (!type && key === "semua")
                  ? "bg-secondary shadow-brutal-sm"
                  : "bg-white hover:bg-muted",
              )}
            >
              {label}
              {count > 0 && (
                <span className="rounded-sm border-2 border-ink bg-white px-1 font-mono text-xs">
                  {count}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <nav
          aria-label="Status"
          className="flex flex-wrap gap-x-4 gap-y-2 text-sm"
        >
          {VALIDATION_STATUSES.map((s) => (
            <Link
              key={s}
              href={href({ status: s })}
              aria-current={status === s ? "page" : undefined}
              className={cn(
                "font-bold underline-offset-4",
                status === s
                  ? "underline decoration-3"
                  : "text-muted-foreground hover:underline",
              )}
            >
              {VALIDATION_LABEL[s]}
            </Link>
          ))}
          <span className="text-muted-foreground">
            · {LOOKBACK_DAYS} hari terakhir
          </span>
        </nav>
        <ValidationList key={`${jenis}:${status}`} items={items} />
      </section>
    </div>
  );
}

async function loadCorrections(facilityIds: string[]) {
  const requests = await db
    .select({
      r: correctionRequest,
      by: userTable.name,
    })
    .from(correctionRequest)
    .innerJoin(userTable, eq(correctionRequest.requestedBy, userTable.id))
    .where(
      and(
        inArray(correctionRequest.facilityId, facilityIds),
        eq(correctionRequest.status, "menunggu"),
      ),
    )
    .orderBy(asc(correctionRequest.createdAt))
    .limit(100);

  const items: CorrectionItem[] = [];
  for (const { r, by } of requests) {
    const type = r.entityType as CorrectableType;
    const [current, [row]] = await Promise.all([
      currentValues(db, type, r.entityId),
      listRecords(db, {
        facilityIds: [r.facilityId],
        types: [type],
        ids: [r.entityId],
      }),
    ]);
    if (!current) continue;
    items.push({
      id: r.id,
      type,
      summary: row?.summary ?? RECORD_LABEL[type],
      requestedByName: by,
      createdAt: r.createdAt.toISOString(),
      reason: r.reason,
      before: current.values,
      after: r.proposed as Record<string, unknown>,
      stale: current.version !== r.baseVersion,
    });
  }

  const categories = await db
    .select({ id: wasteCategory.id, name: wasteCategory.name })
    .from(wasteCategory);
  const names = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  return { items, names };
}

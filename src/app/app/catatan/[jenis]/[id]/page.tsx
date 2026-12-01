import { AlertTriangle, ArrowLeft, Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ProofViewer } from "@/components/delivery/photo-dialog";
import { StatusBadge } from "@/components/records/record-item";
import { FacilityCardsSkeleton } from "@/components/skeletons";
import { auditActionLabel, auditValue } from "@/lib/audit-labels";
import { formatDateTime } from "@/lib/format";
import { FIELD_LABEL, formatValue } from "@/lib/record-values";
import {
  CORRECTION_STATUS_LABEL,
  RECORD_LABEL,
  RECORD_TYPES,
  type RecordType,
} from "@/lib/records";
import { auditChanges } from "@/server/audit-queries";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { getRecordDetail } from "@/server/records/detail";

export const metadata: Metadata = { title: "Rincian catatan" };

// One record and everything around it (FK09). Any role at the record's
// facility may open it; another facility's record is a plain 404 (NFK03 #10).

export default function RecordDetailPage({
  params,
}: PageProps<"/app/catatan/[jenis]/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <BackLink />
      <Suspense fallback={<FacilityCardsSkeleton />}>
        <Detail params={params} />
      </Suspense>
    </div>
  );
}

function BackLink() {
  return (
    <Link
      href="/app/catatan"
      className="inline-flex items-center gap-1 self-start font-bold underline decoration-2 underline-offset-4"
    >
      <ArrowLeft aria-hidden className="size-4" /> Catatan
    </Link>
  );
}

async function Detail({
  params,
}: {
  params: PageProps<"/app/catatan/[jenis]/[id]">["params"];
}) {
  const { jenis, id } = await params;
  if (
    !(RECORD_TYPES as readonly string[]).includes(jenis) ||
    !z.uuid().safeParse(id).success
  ) {
    notFound();
  }
  const type = jenis as RecordType;
  const user = await requireUser(`/app/catatan/${jenis}/${id}`);
  const detail = await getRecordDetail(db, {
    facilityIds: user.isAdmin
      ? null
      : user.memberships.map((m) => m.facilityId),
    type,
    id,
  });
  if (!detail) notFound();
  const { record, meta, photoIds, corrections, audit, names } = detail;
  const fields = Object.entries(record.values);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
      <article className="flex flex-col gap-5 rounded-md border-3 border-ink bg-card p-5 shadow-brutal">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-sm border-2 border-ink bg-muted px-2 py-0.5 font-mono text-xs font-bold uppercase">
            {RECORD_LABEL[type]}
            {record.version > 1 && ` · versi ${record.version}`}
          </span>
          <StatusBadge status={record.validationStatus} />
        </div>
        <div>
          <h1 className="text-3xl">{record.summary}</h1>
          <p className="mt-1 text-muted-foreground">{record.detail}</p>
        </div>

        {(record.dupFlag || record.clockSkew) && (
          <div className="flex flex-wrap gap-2">
            {record.dupFlag && (
              <span className="inline-flex items-center gap-1 border-2 border-ink bg-secondary px-2 py-0.5 text-sm font-bold">
                <AlertTriangle aria-hidden className="size-4" /> Kemungkinan
                ganda
              </span>
            )}
            {record.clockSkew && (
              <span className="inline-flex items-center gap-1 border-2 border-ink bg-secondary px-2 py-0.5 text-sm font-bold">
                <Clock aria-hidden className="size-4" /> Jam perangkat maju
              </span>
            )}
          </div>
        )}

        {record.statusReason && (
          <p className="rounded-md border-2 border-ink bg-muted p-3 text-sm">
            <span className="font-bold">Alasan status:</span>{" "}
            {record.statusReason}
          </p>
        )}

        {fields.length > 0 && (
          <section>
            <h2 className="text-xl">Isian</h2>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              {fields.map(([key, value]) => (
                <div key={key} className="contents">
                  <dt className="font-bold">{FIELD_LABEL[key] ?? key}</dt>
                  <dd>{formatValue(key, value, names)}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {photoIds.length > 0 && (
          <section className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl">Bukti foto</h2>
            <ProofViewer attachmentIds={photoIds} title={record.summary} />
          </section>
        )}

        {corrections.length > 0 && (
          <section>
            <h2 className="text-xl">Pengajuan koreksi</h2>
            <ul className="mt-2 flex flex-col gap-2">
              {corrections.map((c) => (
                <li
                  key={c.id}
                  className="rounded-md border-2 border-ink p-3 text-sm"
                >
                  <p className="font-bold">
                    {CORRECTION_STATUS_LABEL[c.status] ?? c.status} ·{" "}
                    {c.requestedByName} · {formatDateTime(c.createdAt)}
                  </p>
                  <p className="mt-1">Alasan: {c.reason}</p>
                  <p className="mt-1 text-muted-foreground">
                    Usulan:{" "}
                    {Object.entries(c.proposed as Record<string, unknown>)
                      .map(
                        ([k, v]) =>
                          `${FIELD_LABEL[k] ?? k} ${formatValue(k, v, names)}`,
                      )
                      .join(" · ")}
                  </p>
                  {c.decisionNote && (
                    <p className="mt-1">Catatan PJ: {c.decisionNote}</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>

      <aside className="flex flex-col gap-4">
        <section className="rounded-md border-3 border-ink bg-card p-4 shadow-brutal-sm">
          <h2 className="text-lg">Data catatan</h2>
          <dl className="mt-2 grid gap-2 text-sm">
            <div>
              <dt className="font-bold">Waktu kejadian</dt>
              <dd>{formatDateTime(record.occurredAt)}</dd>
            </div>
            {meta && (
              <div>
                <dt className="font-bold">Diterima server</dt>
                <dd>{formatDateTime(meta.receivedAt)}</dd>
              </div>
            )}
            <div>
              <dt className="font-bold">Dicatat oleh</dt>
              <dd>{record.recordedByName}</dd>
            </div>
            {meta?.validatedAt && (
              <div>
                <dt className="font-bold">Diputuskan</dt>
                <dd>
                  {meta.validatedByName ?? "—"} ·{" "}
                  {formatDateTime(meta.validatedAt)}
                </dd>
              </div>
            )}
            <div>
              <dt className="font-bold">ID</dt>
              <dd className="font-mono text-xs break-all">{record.id}</dd>
            </div>
          </dl>
        </section>

        <section
          className="rounded-md border-3 border-ink bg-card p-4 shadow-brutal-sm"
          data-testid="record-history"
        >
          <h2 className="text-lg">Riwayat</h2>
          {audit.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Belum ada riwayat.
            </p>
          ) : (
            <ol className="mt-2 flex flex-col gap-3 border-l-3 border-ink pl-4">
              {audit.map((a) => {
                const changes = auditChanges(a.before, a.after).filter((c) =>
                  [
                    "grossDag",
                    "tareDag",
                    "weightDag",
                    "categoryId",
                    "method",
                    "validationStatus",
                    "deliveryStatus",
                  ].includes(c.field),
                );
                return (
                  <li key={a.id} className="text-sm">
                    <p className="font-bold">{auditActionLabel(a.action)}</p>
                    <p className="text-muted-foreground">
                      {a.actorName ?? "(akun dihapus)"} · {formatDateTime(a.at)}
                    </p>
                    {a.reason && <p>Alasan: {a.reason}</p>}
                    {a.action !== "buat" &&
                      changes.map((c) => (
                        <p key={c.field} className="font-mono text-xs">
                          {FIELD_LABEL[c.field] ?? c.field}:{" "}
                          {auditValue(c.field, c.before)} →{" "}
                          {auditValue(c.field, c.after)}
                        </p>
                      ))}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </aside>
    </div>
  );
}

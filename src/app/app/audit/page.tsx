import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { PageTitle } from "@/components/auth/page-title";
import { FacilityCardsSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  AUDIT_ENTITY_LABEL,
  auditActionLabel,
  auditEntityLabel,
  auditValue,
} from "@/lib/audit-labels";
import { formatDateTime } from "@/lib/format";
import { wibDayStart } from "@/lib/period";
import { auditChanges, listAudit } from "@/server/audit-queries";
import { db } from "@/server/db";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Jejak audit" };

const DAY_MS = 86_400_000;

export default function AuditPage({ searchParams }: PageProps<"/app/audit">) {
  return (
    <>
      <PageTitle
        title="Jejak audit"
        description="Setiap perubahan data: siapa, kapan, apa yang berubah, dan alasannya. Hanya bisa dibaca; tidak ada yang bisa mengubah atau menghapusnya."
      />
      <Suspense fallback={<FacilityCardsSkeleton />}>
        <Audit searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const str = (v: string | string[] | undefined) =>
  typeof v === "string" && v.trim() ? v.trim() : undefined;

async function Audit({
  searchParams,
}: {
  searchParams: PageProps<"/app/audit">["searchParams"];
}) {
  const { user, facilities } = await requireViewer("/app/audit");
  const params = await searchParams;

  const tps = str(params.tps);
  const facilityId = facilities.some((f) => f.id === tps) ? tps : undefined;
  const jenis = str(params.jenis);
  const entityType = jenis && jenis in AUDIT_ENTITY_LABEL ? jenis : undefined;
  const entityId = str(params.id)?.slice(0, 64);
  const dari = str(params.dari);
  const sampai = str(params.sampai);
  const since = wibDayStart(dari) ?? undefined;
  const untilDay = wibDayStart(sampai);
  const until = untilDay ? new Date(untilDay.getTime() + DAY_MS) : undefined;
  const before = z.coerce.number().int().positive().safeParse(params.sebelum);

  const { rows, nextBeforeId } = await listAudit(db, {
    facilityIds: user.isAdmin ? null : facilities.map((f) => f.id),
    facilityId,
    entityType,
    entityId,
    since,
    until,
    beforeId: before.success ? before.data : undefined,
    limit: 50,
  });

  const keep = new URLSearchParams();
  for (const [k, v] of Object.entries({
    tps: facilityId,
    jenis: entityType,
    id: entityId,
    dari,
    sampai,
  })) {
    if (v) keep.set(k, v);
  }
  const filtered = keep.size > 0;
  if (nextBeforeId) keep.set("sebelum", String(nextBeforeId));

  return (
    <div className="flex flex-col gap-5">
      <form
        method="get"
        action="/app/audit"
        className="grid gap-3 rounded-md border-3 border-ink bg-card p-4 shadow-brutal sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]"
      >
        {facilities.length > 1 && (
          <div className="flex flex-col gap-1">
            <Label htmlFor="audit-tps" className="text-xs">
              TPS 3R
            </Label>
            <NativeSelect
              id="audit-tps"
              name="tps"
              defaultValue={facilityId ?? ""}
              size="sm"
            >
              <NativeSelectOption value="">Semua</NativeSelectOption>
              {facilities.map((f) => (
                <NativeSelectOption key={f.id} value={f.id}>
                  {f.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        )}
        <div className="flex flex-col gap-1">
          <Label htmlFor="audit-jenis" className="text-xs">
            Jenis data
          </Label>
          <NativeSelect
            id="audit-jenis"
            name="jenis"
            defaultValue={entityType ?? ""}
            size="sm"
          >
            <NativeSelectOption value="">Semua</NativeSelectOption>
            {Object.entries(AUDIT_ENTITY_LABEL).map(([key, label]) => (
              <NativeSelectOption key={key} value={key}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="audit-id" className="text-xs">
            ID catatan
          </Label>
          <Input
            id="audit-id"
            name="id"
            defaultValue={entityId}
            placeholder="tempel ID"
            className="h-11 font-mono text-xs"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="audit-dari" className="text-xs">
            Dari tanggal
          </Label>
          <Input
            id="audit-dari"
            name="dari"
            type="date"
            defaultValue={dari}
            className="h-11"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="audit-sampai" className="text-xs">
            Sampai tanggal
          </Label>
          <Input
            id="audit-sampai"
            name="sampai"
            type="date"
            defaultValue={sampai}
            className="h-11"
          />
        </div>
        <div className="flex items-end gap-2">
          <Button type="submit" className="h-11">
            Tampilkan
          </Button>
          {filtered && (
            <Link
              href="/app/audit"
              className="pb-2 text-sm font-bold underline underline-offset-4"
            >
              Reset
            </Link>
          )}
        </div>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-md border-2 border-dashed border-ink p-6 text-center text-muted-foreground">
          Tidak ada perubahan yang cocok dengan filter ini.
        </p>
      ) : (
        <ol className="flex flex-col gap-3" data-testid="audit-list">
          {rows.map((r) => {
            const changes = auditChanges(r.before, r.after);
            return (
              <li
                key={r.id}
                data-testid="audit-row"
                className="rounded-md border-2 border-ink bg-card p-4 shadow-brutal-sm"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="font-heading font-bold">
                    {auditActionLabel(r.action)}{" "}
                    <span className="font-normal text-muted-foreground">
                      · {auditEntityLabel(r.entityType)}
                    </span>
                  </p>
                  <time
                    dateTime={r.at.toISOString()}
                    className="font-mono text-xs"
                  >
                    {formatDateTime(r.at)}
                  </time>
                </div>
                <p className="mt-1 text-sm">
                  oleh <strong>{r.actorName ?? "(akun dihapus)"}</strong>
                  {r.facilityName && facilities.length > 1
                    ? ` · ${r.facilityName}`
                    : ""}
                  {r.opId ? " · dari perangkat (sinkron)" : ""}
                </p>
                {r.reason && (
                  <p className="mt-1 text-sm">
                    <span className="font-bold">Alasan:</span> {r.reason}
                  </p>
                )}
                {changes.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm font-bold underline decoration-2 underline-offset-4">
                      {changes.length} isian
                    </summary>
                    <table className="mt-2 w-full text-left text-xs">
                      <thead>
                        <tr className="border-b-2 border-ink">
                          <th className="py-1 pr-2">Isian</th>
                          <th className="py-1 pr-2">Sebelum</th>
                          <th className="py-1">Sesudah</th>
                        </tr>
                      </thead>
                      <tbody>
                        {changes.map((c) => (
                          <tr key={c.field} className="border-b border-ink/20">
                            <td className="py-1 pr-2 font-mono">{c.field}</td>
                            <td className="py-1 pr-2 break-all">
                              {auditValue(c.field, c.before)}
                            </td>
                            <td className="py-1 break-all">
                              {auditValue(c.field, c.after)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                )}
                <Link
                  href={`/app/audit?id=${encodeURIComponent(r.entityId)}`}
                  className="mt-2 inline-block font-mono text-xs text-muted-foreground underline"
                  title="Semua perubahan catatan ini"
                >
                  {r.entityId}
                </Link>
              </li>
            );
          })}
        </ol>
      )}

      {nextBeforeId && (
        <Button asChild variant="outline" className="self-center">
          <Link href={`/app/audit?${keep}`}>Lebih lama</Link>
        </Button>
      )}
    </div>
  );
}

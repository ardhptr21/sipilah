import { and, asc, desc, eq, gte, inArray, ne } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import {
  ConfirmCard,
  type PendingDelivery,
  ProofRow,
} from "@/components/delivery/confirm-card";
import { FacilityCardsSkeleton } from "@/components/skeletons";
import { DELIVERY_STATUS_LABEL } from "@/lib/distribution";
import { formatDateTime } from "@/lib/format";
import { RECORDER_ROLES } from "@/lib/roles";
import { formatKg } from "@/lib/weight";
import { requireRole } from "@/server/auth/session";
import { db } from "@/server/db";
import {
  attachment,
  distribution,
  partner,
  productType,
  residueShipment,
  user as userTable,
} from "@/server/db/schema";

export const metadata: Metadata = { title: "Konfirmasi penerima" };

export default function KonfirmasiPage() {
  return (
    <>
      <PageTitle
        title="Konfirmasi penerima"
        description="Catat jawaban penerima untuk penyaluran dan residu (diterima atau ditolak) dan unggah foto bukti yang menyusul. Stok tidak berubah lagi; barang sudah keluar saat dicatat."
      />
      <Suspense fallback={<FacilityCardsSkeleton />}>
        <Konfirmasi />
      </Suspense>
    </>
  );
}

const RECENT_DAYS = 14;

async function Konfirmasi() {
  const user = await requireRole(RECORDER_ROLES);
  const facilityIds = user.memberships
    .filter((m) => (RECORDER_ROLES as readonly string[]).includes(m.role))
    .map((m) => m.facilityId);
  const since = new Date(Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000);

  const [distributions, residues] = await Promise.all([
    db
      .select({
        id: distribution.id,
        occurredAt: distribution.occurredAt,
        weightDag: distribution.weightDag,
        receivedWeightDag: distribution.receivedWeightDag,
        deliveryStatus: distribution.deliveryStatus,
        deliveryNote: distribution.deliveryNote,
        proofStatus: distribution.proofStatus,
        product: productType.name,
        partner: partner.name,
        by: userTable.name,
      })
      .from(distribution)
      .innerJoin(productType, eq(distribution.productTypeId, productType.id))
      .innerJoin(partner, eq(distribution.partnerId, partner.id))
      .innerJoin(userTable, eq(distribution.recordedBy, userTable.id))
      .where(
        and(
          inArray(distribution.facilityId, facilityIds),
          ne(distribution.validationStatus, "dibatalkan"),
          gte(distribution.occurredAt, since),
        ),
      )
      .orderBy(desc(distribution.occurredAt))
      .limit(200),
    db
      .select({
        id: residueShipment.id,
        occurredAt: residueShipment.occurredAt,
        weightDag: residueShipment.weightDag,
        receivedWeightDag: residueShipment.receivedWeightDag,
        deliveryStatus: residueShipment.deliveryStatus,
        deliveryNote: residueShipment.deliveryNote,
        proofStatus: residueShipment.proofStatus,
        partner: partner.name,
        by: userTable.name,
      })
      .from(residueShipment)
      .innerJoin(partner, eq(residueShipment.partnerId, partner.id))
      .innerJoin(userTable, eq(residueShipment.recordedBy, userTable.id))
      .where(
        and(
          inArray(residueShipment.facilityId, facilityIds),
          ne(residueShipment.validationStatus, "dibatalkan"),
          gte(residueShipment.occurredAt, since),
        ),
      )
      .orderBy(desc(residueShipment.occurredAt))
      .limit(200),
  ]);

  const all = [
    ...distributions.map((d) => ({
      ...d,
      kind: "distribution" as const,
      title: `Penyaluran ${d.product}`,
    })),
    ...residues.map((r) => ({
      ...r,
      kind: "residue" as const,
      title: "Residu",
    })),
  ].sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());

  const photos = all.length
    ? await db
        .select({ id: attachment.id, entityId: attachment.entityId })
        .from(attachment)
        .where(
          inArray(
            attachment.entityId,
            all.map((r) => r.id),
          ),
        )
        .orderBy(asc(attachment.uploadedAt))
    : [];
  const photosOf = (entityId: string) =>
    photos.filter((p) => p.entityId === entityId).map((p) => p.id);

  const pending: PendingDelivery[] = all
    .filter((r) => r.deliveryStatus === "menunggu_konfirmasi")
    .map((r) => ({
      kind: r.kind,
      id: r.id,
      title: r.title,
      weightKg: formatKg(r.weightDag),
      partner: r.partner,
      when: formatDateTime(r.occurredAt),
      by: r.by,
      proofStatus: r.proofStatus,
      attachmentIds: photosOf(r.id),
    }));
  const answered = all.filter(
    (r) => r.deliveryStatus !== "menunggu_konfirmasi",
  );

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h2 className="mb-3 text-xl">Menunggu konfirmasi ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="rounded-md border-2 border-dashed border-ink/40 p-6 text-center text-muted-foreground">
            Tidak ada yang menunggu. Catatan yang masih di perangkat muncul di
            sini setelah tersinkron.
          </p>
        ) : (
          <ul className="flex flex-col gap-4">
            {pending.map((item) => (
              <ConfirmCard key={item.id} item={item} userId={user.id} />
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="mb-3 text-xl">
          Sudah dijawab, {RECENT_DAYS} hari terakhir ({answered.length})
        </h2>
        {answered.length === 0 ? (
          <p className="text-muted-foreground">Belum ada.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {answered.map((r) => (
              <li
                key={r.id}
                className="rounded-md border-2 border-ink bg-white p-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span>
                    <strong>{r.title}</strong> → {r.partner} ·{" "}
                    <span className="font-mono">
                      {formatKg(r.weightDag)} kg
                    </span>
                    {r.receivedWeightDag !== null &&
                      ` (diterima ${formatKg(r.receivedWeightDag)} kg)`}
                    {r.deliveryNote && (
                      <span className="block text-sm text-muted-foreground">
                        {r.deliveryNote}
                      </span>
                    )}
                  </span>
                  <span
                    className={`border-2 border-ink px-2 py-0.5 text-xs font-bold uppercase ${r.deliveryStatus === "diterima" ? "bg-primary" : "bg-destructive"}`}
                  >
                    {DELIVERY_STATUS_LABEL[r.deliveryStatus]}
                  </span>
                </div>
                <ProofRow
                  userId={user.id}
                  entity={
                    r.kind === "distribution"
                      ? "distribution"
                      : "residue_shipment"
                  }
                  entityId={r.id}
                  title={`${r.title} · ${formatKg(r.weightDag)} kg`}
                  proofStatus={r.proofStatus}
                  attachmentIds={photosOf(r.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

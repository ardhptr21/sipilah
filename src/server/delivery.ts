import { and, eq, ne } from "drizzle-orm";
import { type AccessUser, canRecord } from "@/lib/access";
import { writeAudit } from "@/server/audit";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/sync/types";

// Delivery confirmation (PRD §7.5, FK04, FK05). Online only. Changes the delivery
// status, never the stock: goods already left when the record was made. Free of
// "server-only" so it can be tested on PGlite.

export type DeliveryKind = "distribution" | "residue";

const TABLES = {
  distribution: schema.distribution,
  residue: schema.residueShipment,
};

export async function confirmDelivery(options: {
  db: Db;
  actor: AccessUser & { id: string };
  kind: DeliveryKind;
  id: string;
  outcome: "diterima" | "ditolak_penerima";
  receivedWeightDag: number | null;
  note: string | null;
}): Promise<{ ok: boolean; message: string }> {
  const { db, actor, kind, id, outcome, receivedWeightDag, note } = options;
  const table = TABLES[kind];
  const [row] = await db
    .select({ facilityId: table.facilityId })
    .from(table)
    .where(eq(table.id, id))
    .limit(1);
  if (!row || !canRecord(actor, row.facilityId)) {
    return { ok: false, message: "Akses ditolak." };
  }

  // Guarded: only records still awaiting confirmation, never cancelled ones.
  const updated = await db.transaction(async (tx) => {
    const rows = await tx
      .update(table)
      .set({
        deliveryStatus: outcome,
        receivedWeightDag,
        deliveryNote: note,
        confirmedAt: new Date(),
        confirmedBy: actor.id,
      })
      .where(
        and(
          eq(table.id, id),
          eq(table.deliveryStatus, "menunggu_konfirmasi"),
          ne(table.validationStatus, "dibatalkan"),
        ),
      )
      .returning({ id: table.id });
    await writeAudit(
      tx,
      rows.map((r) => ({
        facilityId: row.facilityId,
        entityType:
          kind === "distribution" ? "distribution" : "residue_shipment",
        entityId: r.id,
        action: "konfirmasi_penerima",
        before: { deliveryStatus: "menunggu_konfirmasi" },
        after: { deliveryStatus: outcome, receivedWeightDag },
        reason: note,
        actorUserId: actor.id,
      })),
    );
    return rows;
  });
  if (updated.length === 0) {
    return { ok: false, message: "Sudah dikonfirmasi sebelumnya." };
  }
  return {
    ok: true,
    message: outcome === "diterima" ? "Dicatat diterima." : "Dicatat ditolak.",
  };
}

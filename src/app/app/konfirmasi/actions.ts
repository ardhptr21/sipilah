"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { RECORDER_ROLES } from "@/lib/roles";
import { parseKg } from "@/lib/weight";
import { writeAudit } from "@/server/audit";
import { hasFacilityRole, requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { distribution, residueShipment } from "@/server/db/schema";

// Delivery confirmation (PRD §7.5, FK04, FK05). Online only. Changes the
// delivery status, never the stock: goods already left when the record was made.

export type ConfirmState = { ok: boolean; message: string } | null;

const schema = z
  .object({
    kind: z.enum(["distribution", "residue"]),
    id: z.uuid(),
    outcome: z.enum(["diterima", "ditolak_penerima"]),
    receivedKg: z.string().trim().default(""),
    note: z
      .string()
      .trim()
      .max(300, "Catatan maksimal 300 karakter.")
      .default(""),
  })
  .refine((v) => v.outcome !== "ditolak_penerima" || v.note.length >= 3, {
    message: "Tulis alasan penolakan.",
  });

const TABLES = { distribution, residue: residueShipment };

export async function confirmDeliveryAction(
  _prev: ConfirmState,
  formData: FormData,
): Promise<ConfirmState> {
  const user = await requireUser("/app/konfirmasi");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0].message };
  }
  const { kind, id, outcome, note } = parsed.data;

  let receivedWeightDag: number | null = null;
  if (outcome === "diterima" && parsed.data.receivedKg !== "") {
    receivedWeightDag = parseKg(parsed.data.receivedKg);
    if (receivedWeightDag === null) {
      return {
        ok: false,
        message: "Berat diterima: angka kg, maks. 2 desimal.",
      };
    }
  }

  const table = TABLES[kind];
  const [row] = await db
    .select({ facilityId: table.facilityId })
    .from(table)
    .where(eq(table.id, id))
    .limit(1);
  if (
    !row ||
    (!user.isAdmin && !hasFacilityRole(user, RECORDER_ROLES, row.facilityId))
  ) {
    return { ok: false, message: "Akses ditolak." };
  }

  // Guarded: only records still awaiting confirmation, never cancelled ones.
  const updated = await db.transaction(async (tx) => {
    const rows = await tx
      .update(table)
      .set({
        deliveryStatus: outcome,
        receivedWeightDag,
        deliveryNote: note || null,
        confirmedAt: new Date(),
        confirmedBy: user.id,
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
        reason: note || null,
        actorUserId: user.id,
      })),
    );
    return rows;
  });
  if (updated.length === 0) {
    return { ok: false, message: "Sudah dikonfirmasi sebelumnya." };
  }

  revalidatePath("/app/konfirmasi");
  return {
    ok: true,
    message: outcome === "diterima" ? "Dicatat diterima." : "Dicatat ditolak.",
  };
}

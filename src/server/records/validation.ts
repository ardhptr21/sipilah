import { and, eq, inArray } from "drizzle-orm";
import {
  type RecordType,
  TRANSITIONS,
  type ValidationAction,
} from "@/lib/records";
import { writeAudit } from "@/server/audit";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/sync/types";
import { type Actor, canManage, RECORD_TABLE } from "./tables";

// Validate / reject / cancel (PRD FK09, §7.5). Only `tervalidasi` records count
// in reports and the mass balance, so cancelling a distribution or batch removes
// it from every total: that is the reversing entry, with the history kept.

export type ValidationResult =
  | { ok: true; changed: number; skipped: number }
  | { ok: false; message: string };

export async function changeValidation(options: {
  db: Db;
  actor: Actor;
  type: RecordType;
  ids: string[];
  action: ValidationAction;
  reason?: string | null;
}): Promise<ValidationResult> {
  const { db, actor, type, action } = options;
  const ids = [...new Set(options.ids)];
  const rule = TRANSITIONS[action];
  const reason = options.reason?.trim() || null;
  if (ids.length === 0)
    return { ok: false, message: "Tidak ada catatan dipilih." };
  if (ids.length > 500)
    return { ok: false, message: "Maksimal 500 catatan sekaligus." };
  if (rule.needsReason && (!reason || reason.length < 3)) {
    return { ok: false, message: "Tulis alasannya (minimal 3 karakter)." };
  }

  const table = RECORD_TABLE[type];
  const rows = await db
    .select({
      id: table.id,
      facilityId: table.facilityId,
      validationStatus: table.validationStatus,
    })
    .from(table)
    .where(inArray(table.id, ids));
  if (rows.length !== ids.length) {
    return { ok: false, message: "Sebagian catatan tidak ditemukan." };
  }
  if (rows.some((r) => !canManage(actor, r.facilityId))) {
    return { ok: false, message: "Akses ditolak." };
  }

  const eligible = rows.filter((r) =>
    (rule.from as readonly string[]).includes(r.validationStatus),
  );
  if (eligible.length === 0) {
    return { ok: true, changed: 0, skipped: rows.length };
  }

  const now = new Date();
  const changed = await db.transaction(async (tx) => {
    // Guarded update: a concurrent change to another status is left alone.
    const updated = await tx
      .update(table)
      .set({
        validationStatus: rule.to,
        validatedBy: actor.id,
        validatedAt: now,
        statusReason: reason,
      })
      .where(
        and(
          inArray(
            table.id,
            eligible.map((r) => r.id),
          ),
          inArray(table.validationStatus, [...rule.from]),
        ),
      )
      .returning({ id: table.id, facilityId: table.facilityId });

    const before = new Map(eligible.map((r) => [r.id, r.validationStatus]));
    await writeAudit(
      tx,
      updated.map((r) => ({
        facilityId: r.facilityId,
        entityType: type,
        entityId: r.id,
        action,
        before: { validationStatus: before.get(r.id) },
        after: { validationStatus: rule.to },
        reason,
        actorUserId: actor.id,
      })),
    );

    // A cancelled batch stops running, and its batch loss goes with it.
    if (type === "batch" && action === "batalkan" && updated.length > 0) {
      const batchIds = updated.map((r) => r.id);
      await tx
        .update(schema.batch)
        .set({ status: "dibatalkan" })
        .where(
          and(
            inArray(schema.batch.id, batchIds),
            eq(schema.batch.status, "berjalan"),
          ),
        );
      const losses = await tx
        .update(schema.lossRecord)
        .set({
          validationStatus: "dibatalkan",
          validatedBy: actor.id,
          validatedAt: now,
          statusReason: `Batch dibatalkan: ${reason}`,
        })
        .where(inArray(schema.lossRecord.batchId, batchIds))
        .returning({
          id: schema.lossRecord.id,
          facilityId: schema.lossRecord.facilityId,
        });
      await writeAudit(
        tx,
        losses.map((l) => ({
          facilityId: l.facilityId,
          entityType: "loss",
          entityId: l.id,
          action: "batalkan",
          after: { validationStatus: "dibatalkan" },
          reason: `Batch dibatalkan: ${reason}`,
          actorUserId: actor.id,
        })),
      );
    }
    return updated.length;
  });

  return { ok: true, changed, skipped: rows.length - changed };
}

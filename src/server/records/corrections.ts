import { and, eq } from "drizzle-orm";
import { CORRECTION_SCHEMAS, type CorrectableType } from "@/lib/records";
import { RECORDER_ROLES } from "@/lib/roles";
import { writeAudit } from "@/server/audit";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/sync/types";
import { type Actor, canManage, RECORD_TABLE } from "./tables";

// Corrections (PRD FK09). A recorder proposes new values; the PJ approves (new
// version, audited before/after) or rejects. If the record changed since the
// request was made, approval is refused as a version conflict.

export type CorrectionResult = { ok: boolean; message: string };

const CORRECTABLE_COLUMNS: Record<CorrectableType, string[]> = {
  intake: ["grossDag", "tareDag", "categoryId", "method", "note"],
  distribution: ["weightDag", "method", "note"],
  residue_shipment: ["weightDag", "method", "note"],
  loss: ["weightDag", "method", "reason"],
};

/** Current values of the correctable fields, for the form and the audit "before". */
export async function currentValues(db: Db, type: CorrectableType, id: string) {
  const table = RECORD_TABLE[type];
  const [row] = await db.select().from(table).where(eq(table.id, id)).limit(1);
  if (!row) return null;
  const values = Object.fromEntries(
    CORRECTABLE_COLUMNS[type].map((c) => [
      c,
      (row as Record<string, unknown>)[c],
    ]),
  );
  return {
    values,
    facilityId: row.facilityId,
    version: row.version,
    validationStatus: row.validationStatus,
    recordedBy: row.recordedBy,
  };
}

export async function requestCorrection(options: {
  db: Db;
  actor: Actor;
  type: CorrectableType;
  id: string;
  proposed: unknown;
  reason: string;
}): Promise<CorrectionResult> {
  const { db, actor, type, id } = options;
  const reason = options.reason.trim();
  if (reason.length < 3) return { ok: false, message: "Tulis alasan koreksi." };

  const current = await currentValues(db, type, id);
  if (!current) return { ok: false, message: "Catatan tidak ditemukan." };
  const isRecorder = actor.memberships.some(
    (m) =>
      m.facilityId === current.facilityId &&
      (RECORDER_ROLES as readonly string[]).includes(m.role),
  );
  if (!isRecorder && !actor.isAdmin)
    return { ok: false, message: "Akses ditolak." };
  if (current.validationStatus === "dibatalkan") {
    return { ok: false, message: "Catatan sudah dibatalkan." };
  }

  const parsed = CORRECTION_SCHEMAS[type].safeParse(options.proposed);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0].message };
  }
  const changed = Object.entries(parsed.data).filter(
    ([k, v]) => (current.values[k] ?? null) !== (v ?? null),
  );
  if (changed.length === 0) {
    return { ok: false, message: "Tidak ada yang berubah." };
  }
  if (type === "intake" && "categoryId" in parsed.data) {
    const [cat] = await db
      .select({ id: schema.wasteCategory.id })
      .from(schema.wasteCategory)
      .where(eq(schema.wasteCategory.id, parsed.data.categoryId))
      .limit(1);
    if (!cat) return { ok: false, message: "Kategori tidak dikenal." };
  }

  const [pending] = await db
    .select({ id: schema.correctionRequest.id })
    .from(schema.correctionRequest)
    .where(
      and(
        eq(schema.correctionRequest.entityId, id),
        eq(schema.correctionRequest.status, "menunggu"),
      ),
    )
    .limit(1);
  if (pending) {
    return {
      ok: false,
      message: "Masih ada koreksi yang menunggu untuk catatan ini.",
    };
  }

  await db.transaction(async (tx) => {
    const [req] = await tx
      .insert(schema.correctionRequest)
      .values({
        facilityId: current.facilityId,
        entityType: type,
        entityId: id,
        baseVersion: current.version,
        proposed: parsed.data,
        reason,
        requestedBy: actor.id,
      })
      .returning({ id: schema.correctionRequest.id });
    await writeAudit(tx, {
      facilityId: current.facilityId,
      entityType: type,
      entityId: id,
      action: "koreksi_diajukan",
      before: current.values,
      after: parsed.data,
      reason,
      actorUserId: actor.id,
      opId: null,
    });
    return req;
  });
  return { ok: true, message: "Koreksi diajukan. Menunggu keputusan PJ." };
}

export async function decideCorrection(options: {
  db: Db;
  actor: Actor;
  requestId: string;
  approve: boolean;
  note?: string | null;
}): Promise<CorrectionResult> {
  const { db, actor, requestId, approve } = options;
  const note = options.note?.trim() || null;
  const [req] = await db
    .select()
    .from(schema.correctionRequest)
    .where(eq(schema.correctionRequest.id, requestId))
    .limit(1);
  if (!req) return { ok: false, message: "Permintaan tidak ditemukan." };
  if (!canManage(actor, req.facilityId))
    return { ok: false, message: "Akses ditolak." };
  if (req.status !== "menunggu")
    return { ok: false, message: "Sudah diputuskan." };
  if (!approve && (!note || note.length < 3)) {
    return { ok: false, message: "Tulis alasan penolakan." };
  }

  const type = req.entityType as CorrectableType;
  const table = RECORD_TABLE[type];
  const now = new Date();
  const decide = (status: "disetujui" | "ditolak" | "konflik") => ({
    status,
    decidedBy: actor.id,
    decidedAt: now,
    decisionNote: note,
  });

  if (!approve) {
    await db.transaction(async (tx) => {
      await tx
        .update(schema.correctionRequest)
        .set(decide("ditolak"))
        .where(eq(schema.correctionRequest.id, requestId));
      await writeAudit(tx, {
        facilityId: req.facilityId,
        entityType: type,
        entityId: req.entityId,
        action: "koreksi_ditolak",
        reason: note,
        actorUserId: actor.id,
      });
    });
    return { ok: true, message: "Koreksi ditolak." };
  }

  const current = await currentValues(db, type, req.entityId);
  if (!current || current.version !== req.baseVersion) {
    await db.transaction(async (tx) => {
      await tx
        .update(schema.correctionRequest)
        .set(decide("konflik"))
        .where(eq(schema.correctionRequest.id, requestId));
      await writeAudit(tx, {
        facilityId: req.facilityId,
        entityType: type,
        entityId: req.entityId,
        action: "koreksi_konflik",
        before: { baseVersion: req.baseVersion },
        after: { currentVersion: current?.version ?? null },
        reason: note,
        actorUserId: actor.id,
      });
    });
    return {
      ok: false,
      message: "Catatan sudah berubah sejak koreksi diajukan (konflik versi).",
    };
  }
  if (current.validationStatus === "dibatalkan") {
    return { ok: false, message: "Catatan sudah dibatalkan." };
  }

  const ok = await db.transaction(async (tx) => {
    // Guarded on version: two approvals can't both apply.
    const updated = await tx
      .update(table)
      .set({
        ...(req.proposed as Record<string, unknown>),
        version: req.baseVersion + 1,
        validationStatus: "tervalidasi",
        validatedBy: actor.id,
        validatedAt: now,
        statusReason: `Koreksi: ${req.reason}`,
      })
      .where(
        and(eq(table.id, req.entityId), eq(table.version, req.baseVersion)),
      )
      .returning({ id: table.id });
    if (updated.length === 0) return false;
    await tx
      .update(schema.correctionRequest)
      .set(decide("disetujui"))
      .where(eq(schema.correctionRequest.id, requestId));
    await writeAudit(tx, {
      facilityId: req.facilityId,
      entityType: type,
      entityId: req.entityId,
      action: "koreksi_disetujui",
      before: { ...current.values, version: current.version },
      after: { ...(req.proposed as object), version: req.baseVersion + 1 },
      reason: req.reason,
      actorUserId: actor.id,
    });
    return true;
  });
  if (!ok) return { ok: false, message: "Konflik versi. Muat ulang halaman." };
  return { ok: true, message: "Koreksi disetujui; versi baru tervalidasi." };
}

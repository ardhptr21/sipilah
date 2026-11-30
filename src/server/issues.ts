import { and, eq, inArray } from "drizzle-orm";
import { type IssueStatus, NEXT_STATUS } from "@/lib/issues";
import { writeAudit } from "@/server/audit";
import * as schema from "@/server/db/schema";
import { type Actor, canManage } from "@/server/records/tables";
import type { Db } from "@/server/sync/types";

// Issue status flow (PRD FK07): dilaporkan → diverifikasi → ditangani → selesai.
// One step at a time, by the PJ. Every move is an issue_event + an audit row.
// `selesai` needs a resolution action and date; the DB CHECK backs this up.

export type TransitionResult = {
  ok: boolean;
  message: string;
  status?: 422 | 403 | 404 | 409;
};

export async function transitionIssue(options: {
  db: Db;
  actor: Actor;
  issueId: string;
  to: IssueStatus;
  note?: string | null;
  picUserId?: string | null;
  resolutionAction?: string | null;
  resolvedAt?: Date | null;
  now?: Date;
}): Promise<TransitionResult> {
  const { db, actor, issueId, to } = options;
  const now = options.now ?? new Date();
  const note = options.note?.trim() || null;

  const [row] = await db
    .select()
    .from(schema.issue)
    .where(eq(schema.issue.id, issueId))
    .limit(1);
  if (!row)
    return { ok: false, status: 404, message: "Kendala tidak ditemukan." };
  if (!canManage(actor, row.facilityId)) {
    return { ok: false, status: 403, message: "Akses ditolak." };
  }
  if (NEXT_STATUS[row.status] !== to) {
    return {
      ok: false,
      status: 409,
      message: `Dari "${row.status}" hanya bisa ke "${NEXT_STATUS[row.status] ?? "—"}".`,
    };
  }

  const changes: Partial<typeof schema.issue.$inferInsert> = { status: to };

  if (to === "diverifikasi") {
    const pic = options.picUserId ?? row.picUserId;
    if (!pic) {
      return {
        ok: false,
        status: 422,
        message: "Tentukan PIC (penanggung jawab tindak lanjut).",
      };
    }
    const [member] = await db
      .select({ id: schema.membership.id })
      .from(schema.membership)
      .where(
        and(
          eq(schema.membership.userId, pic),
          eq(schema.membership.facilityId, row.facilityId),
          inArray(schema.membership.role, ["petugas", "penanggung_jawab"]),
        ),
      )
      .limit(1);
    if (!member) {
      return {
        ok: false,
        status: 422,
        message: "PIC harus petugas atau PJ TPS 3R ini.",
      };
    }
    changes.picUserId = pic;
  }

  if (to === "selesai") {
    const action = options.resolutionAction?.trim() ?? "";
    if (action.length < 5) {
      return {
        ok: false,
        status: 422,
        message: "Isi tindakan penyelesaian (minimal 5 karakter).",
      };
    }
    const at = options.resolvedAt;
    if (!at || Number.isNaN(at.getTime())) {
      return { ok: false, status: 422, message: "Isi tanggal penyelesaian." };
    }
    if (at.getTime() > now.getTime() + 60_000) {
      return {
        ok: false,
        status: 422,
        message: "Tanggal penyelesaian tidak boleh di masa depan.",
      };
    }
    // The form picks a minute, not a second: compare at minute granularity.
    const occurredMinute = Math.floor(row.occurredAt.getTime() / 60_000);
    if (Math.floor(at.getTime() / 60_000) < occurredMinute) {
      return {
        ok: false,
        status: 422,
        message: "Tanggal penyelesaian lebih awal dari kejadian.",
      };
    }
    changes.resolutionAction = action;
    changes.resolvedAt = at;
  }

  const moved = await db.transaction(async (tx) => {
    const updated = await tx
      .update(schema.issue)
      .set(changes)
      .where(
        and(eq(schema.issue.id, issueId), eq(schema.issue.status, row.status)),
      )
      .returning({ id: schema.issue.id });
    if (updated.length === 0) return false;
    await tx.insert(schema.issueEvent).values({
      issueId,
      fromStatus: row.status,
      toStatus: to,
      note:
        to === "selesai"
          ? [changes.resolutionAction, note].filter(Boolean).join(" — ")
          : note,
      actorUserId: actor.id,
    });
    await writeAudit(tx, {
      facilityId: row.facilityId,
      entityType: "issue",
      entityId: issueId,
      action: `status_${to}`,
      before: { status: row.status, picUserId: row.picUserId },
      after: changes,
      reason: note,
      actorUserId: actor.id,
    });
    return true;
  });
  if (!moved) {
    return {
      ok: false,
      status: 409,
      message: "Status sudah berubah. Muat ulang halaman.",
    };
  }
  return { ok: true, message: `Status: ${to}.` };
}

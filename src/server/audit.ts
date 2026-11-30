import * as schema from "@/server/db/schema";
import type { Db, Tx } from "@/server/sync/types";

// Audit trail writer (PRD FK09, NFK07). Insert-only: the table rejects updates
// and deletes at the database level. Call it inside the same transaction as the
// change so a change never lands without its audit row.

export type AuditEntry = {
  facilityId: string | null;
  entityType: string;
  entityId: string;
  action: string;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  actorUserId: string;
  opId?: string | null;
};

export async function writeAudit(
  db: Db | Tx,
  entries: AuditEntry | AuditEntry[],
) {
  const rows = Array.isArray(entries) ? entries : [entries];
  if (rows.length === 0) return;
  await db.insert(schema.auditLog).values(
    rows.map((e) => ({
      facilityId: e.facilityId,
      entityType: e.entityType,
      entityId: e.entityId,
      action: e.action,
      before: e.before ?? null,
      after: e.after ?? null,
      reason: e.reason ?? null,
      actorUserId: e.actorUserId,
      opId: e.opId ?? null,
    })),
  );
}

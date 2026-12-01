import { and, desc, eq, gte, inArray, isNull, lt, or } from "drizzle-orm";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/sync/types";

// Audit viewer (PRD FK09, /app/audit): read-only. Scoped per facility in the
// query itself; rows without a facility are global master data (categories,
// containers, …) and visible to every viewer. Free of "server-only" for tests.

export type AuditFilter = {
  /** Facilities the viewer may see; `null` = all (admin). */
  facilityIds: string[] | null;
  /** Narrow to one facility (must be within `facilityIds`). */
  facilityId?: string;
  entityType?: string;
  entityId?: string;
  actorUserId?: string;
  since?: Date;
  until?: Date;
  /** Keyset pagination: rows older than this id. */
  beforeId?: number;
  limit?: number;
};

export type AuditRow = {
  id: number;
  at: Date;
  facilityId: string | null;
  facilityName: string | null;
  entityType: string;
  entityId: string;
  action: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  actorUserId: string;
  /** null when the account was deleted later. */
  actorName: string | null;
  opId: string | null;
};

export async function listAudit(
  db: Db,
  filter: AuditFilter,
): Promise<{ rows: AuditRow[]; nextBeforeId: number | null }> {
  const a = schema.auditLog;
  const limit = Math.min(filter.limit ?? 50, 200);

  if (filter.facilityIds && filter.facilityIds.length === 0) {
    return { rows: [], nextBeforeId: null };
  }
  if (
    filter.facilityId &&
    filter.facilityIds &&
    !filter.facilityIds.includes(filter.facilityId)
  ) {
    return { rows: [], nextBeforeId: null };
  }

  const scope = filter.facilityId
    ? eq(a.facilityId, filter.facilityId)
    : filter.facilityIds
      ? or(inArray(a.facilityId, filter.facilityIds), isNull(a.facilityId))
      : undefined;

  const rows = await db
    .select({
      id: a.id,
      at: a.at,
      facilityId: a.facilityId,
      facilityName: schema.facility.name,
      entityType: a.entityType,
      entityId: a.entityId,
      action: a.action,
      before: a.before,
      after: a.after,
      reason: a.reason,
      actorUserId: a.actorUserId,
      actorName: schema.user.name,
      opId: a.opId,
    })
    .from(a)
    // Left join: the actor's account may have been deleted since.
    .leftJoin(schema.user, eq(a.actorUserId, schema.user.id))
    .leftJoin(schema.facility, eq(a.facilityId, schema.facility.id))
    .where(
      and(
        scope,
        filter.entityType ? eq(a.entityType, filter.entityType) : undefined,
        filter.entityId ? eq(a.entityId, filter.entityId) : undefined,
        filter.actorUserId ? eq(a.actorUserId, filter.actorUserId) : undefined,
        filter.since ? gte(a.at, filter.since) : undefined,
        filter.until ? lt(a.at, filter.until) : undefined,
        filter.beforeId ? lt(a.id, filter.beforeId) : undefined,
      ),
    )
    .orderBy(desc(a.id))
    .limit(limit + 1);

  const more = rows.length > limit;
  const page = more ? rows.slice(0, limit) : rows;
  return {
    rows: page,
    nextBeforeId: more ? page[page.length - 1].id : null,
  };
}

/** Field-level differences between two audit snapshots, for display. */
export function auditChanges(
  before: unknown,
  after: unknown,
): { field: string; before: unknown; after: unknown }[] {
  const b = (before && typeof before === "object" ? before : {}) as Record<
    string,
    unknown
  >;
  const n = (after && typeof after === "object" ? after : {}) as Record<
    string,
    unknown
  >;
  const fields = [...new Set([...Object.keys(b), ...Object.keys(n)])];
  return fields
    .filter((f) => JSON.stringify(b[f]) !== JSON.stringify(n[f]))
    .map((f) => ({ field: f, before: b[f], after: n[f] }));
}

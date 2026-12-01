import "server-only";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import * as schema from "@/server/db/schema";

// Read side of the issue board (PRD FK07): any member of the facility may view;
// only the PJ (or an admin) acts.

export async function requireIssueViewer(next: string) {
  const user = await requireUser(next);
  const facilities = await db
    .select({ id: schema.facility.id, name: schema.facility.name })
    .from(schema.facility)
    .where(
      user.isAdmin
        ? eq(schema.facility.active, true)
        : inArray(
            schema.facility.id,
            user.memberships.length
              ? user.memberships.map((m) => m.facilityId)
              : ["00000000-0000-0000-0000-000000000000"],
          ),
    )
    .orderBy(asc(schema.facility.name));
  const canManage = (facilityId: string) =>
    user.isAdmin ||
    user.memberships.some(
      (m) => m.facilityId === facilityId && m.role === "penanggung_jawab",
    );
  return { user, facilities, canManage };
}

const reporter = alias(schema.user, "reporter");
const pic = alias(schema.user, "pic");

const issueColumns = {
  id: schema.issue.id,
  facilityId: schema.issue.facilityId,
  facilityName: schema.facility.name,
  occurredAt: schema.issue.occurredAt,
  type: schema.issue.type,
  severity: schema.issue.severity,
  impact: schema.issue.impact,
  status: schema.issue.status,
  picUserId: schema.issue.picUserId,
  picName: pic.name,
  reporterName: reporter.name,
  resolutionAction: schema.issue.resolutionAction,
  resolvedAt: schema.issue.resolvedAt,
};

export function listIssues(facilityIds: string[], open: boolean) {
  if (facilityIds.length === 0) return Promise.resolve([]);
  return db
    .select(issueColumns)
    .from(schema.issue)
    .innerJoin(schema.facility, eq(schema.issue.facilityId, schema.facility.id))
    .innerJoin(reporter, eq(schema.issue.recordedBy, reporter.id))
    .leftJoin(pic, eq(schema.issue.picUserId, pic.id))
    .where(
      and(
        inArray(schema.issue.facilityId, facilityIds),
        open
          ? ne(schema.issue.status, "selesai")
          : eq(schema.issue.status, "selesai"),
      ),
    )
    .orderBy(desc(schema.issue.occurredAt))
    .limit(200);
}

export async function getIssue(id: string) {
  const [row] = await db
    .select(issueColumns)
    .from(schema.issue)
    .innerJoin(schema.facility, eq(schema.issue.facilityId, schema.facility.id))
    .innerJoin(reporter, eq(schema.issue.recordedBy, reporter.id))
    .leftJoin(pic, eq(schema.issue.picUserId, pic.id))
    .where(eq(schema.issue.id, id))
    .limit(1);
  if (!row) return null;
  const [events, photos, members] = await Promise.all([
    db
      .select({
        id: schema.issueEvent.id,
        toStatus: schema.issueEvent.toStatus,
        note: schema.issueEvent.note,
        actorName: schema.user.name,
        at: schema.issueEvent.at,
      })
      .from(schema.issueEvent)
      .innerJoin(schema.user, eq(schema.issueEvent.actorUserId, schema.user.id))
      .where(eq(schema.issueEvent.issueId, id))
      .orderBy(asc(schema.issueEvent.at)),
    db
      .select({ id: schema.attachment.id })
      .from(schema.attachment)
      .where(
        and(
          eq(schema.attachment.entityType, "issue"),
          eq(schema.attachment.entityId, id),
        ),
      )
      .orderBy(asc(schema.attachment.uploadedAt)),
    db
      .select({ id: schema.user.id, name: schema.user.name })
      .from(schema.membership)
      .innerJoin(schema.user, eq(schema.membership.userId, schema.user.id))
      .where(
        and(
          eq(schema.membership.facilityId, row.facilityId),
          eq(schema.membership.active, true),
          // PIC = facility staff; DLH monitors are not assignees.
          inArray(schema.membership.role, ["petugas", "penanggung_jawab"]),
        ),
      )
      .orderBy(asc(schema.user.name)),
  ]);
  return { issue: row, events, photoIds: photos.map((p) => p.id), members };
}

/** Open issues per facility, for the dashboard tile. */
export async function openIssueCounts(facilityId: string) {
  const rows = await db
    .select({ severity: schema.issue.severity, status: schema.issue.status })
    .from(schema.issue)
    .where(
      and(
        eq(schema.issue.facilityId, facilityId),
        ne(schema.issue.status, "selesai"),
      ),
    );
  return {
    open: rows.length,
    high: rows.filter((r) => r.severity === "tinggi").length,
    unverified: rows.filter((r) => r.status === "dilaporkan").length,
  };
}

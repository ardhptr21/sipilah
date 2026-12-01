import { and, asc, desc, eq } from "drizzle-orm";
import type { RecordType } from "@/lib/records";
import { listAudit } from "@/server/audit-queries";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/sync/types";
import { listRecords } from "./list";
import { RECORD_TABLE } from "./tables";

// One record with everything around it (FK09): its fields, who validated it,
// proof photos, correction requests and the audit trail. Scoped per facility:
// a record outside `facilityIds` is reported as missing (404, NFK03).

const PROOF_ENTITY: Partial<Record<RecordType, string>> = {
  distribution: "distribution",
  residue_shipment: "residue_shipment",
};

export async function getRecordDetail(
  db: Db,
  options: { facilityIds: string[] | null; type: RecordType; id: string },
) {
  const { type, id } = options;
  const facilityIds =
    options.facilityIds ??
    (await db.select({ id: schema.facility.id }).from(schema.facility)).map(
      (f) => f.id,
    );
  const [row] = await listRecords(db, {
    facilityIds,
    types: [type],
    ids: [id],
    limit: 1,
  });
  if (!row) return null;

  const t = RECORD_TABLE[type];
  const validator = schema.user;
  const [meta] = await db
    .select({
      receivedAt: t.receivedAt,
      validatedAt: t.validatedAt,
      validatedByName: validator.name,
      deviceId: t.deviceId,
    })
    .from(t)
    .leftJoin(validator, eq(t.validatedBy, validator.id))
    .where(eq(t.id, id))
    .limit(1);

  const proofEntity = PROOF_ENTITY[type];
  const [photos, corrections, audit, categories] = await Promise.all([
    proofEntity
      ? db
          .select({ id: schema.attachment.id })
          .from(schema.attachment)
          .where(
            and(
              eq(schema.attachment.entityType, proofEntity),
              eq(schema.attachment.entityId, id),
            ),
          )
          .orderBy(asc(schema.attachment.uploadedAt))
      : Promise.resolve([]),
    db
      .select({
        id: schema.correctionRequest.id,
        proposed: schema.correctionRequest.proposed,
        reason: schema.correctionRequest.reason,
        status: schema.correctionRequest.status,
        decisionNote: schema.correctionRequest.decisionNote,
        createdAt: schema.correctionRequest.createdAt,
        requestedByName: schema.user.name,
      })
      .from(schema.correctionRequest)
      .innerJoin(
        schema.user,
        eq(schema.correctionRequest.requestedBy, schema.user.id),
      )
      .where(
        and(
          eq(schema.correctionRequest.entityType, type),
          eq(schema.correctionRequest.entityId, id),
        ),
      )
      .orderBy(desc(schema.correctionRequest.createdAt)),
    listAudit(db, { facilityIds, entityId: id, limit: 100 }),
    db
      .select({ id: schema.wasteCategory.id, name: schema.wasteCategory.name })
      .from(schema.wasteCategory),
  ]);

  return {
    record: row,
    meta: meta ?? null,
    photoIds: photos.map((p) => p.id),
    corrections,
    audit: audit.rows,
    names: Object.fromEntries(categories.map((c) => [c.id, c.name])),
  };
}

import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import type {
  OpenBatch,
  PullResponse,
  RecordStatus,
  SyncEntity,
} from "@/lib/sync-protocol";
import * as schema from "@/server/db/schema";
import type { Db, SyncUser } from "./types";

// Sync pull (PRD §12.4): master data for the user's facilities + server status
// of the user's recent records. Small enough to send in full every time.

const RECENT_DAYS = 14;
const RECENT_LIMIT = 500;

export async function buildPull(db: Db, user: SyncUser): Promise<PullResponse> {
  const facilityIds = [...new Set(user.memberships.map((m) => m.facilityId))];
  const since = new Date(Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000);
  const hasFacilities = facilityIds.length > 0;

  const [
    facilities,
    categories,
    containers,
    serviceAreas,
    productTypes,
    processTypes,
    partners,
    openBatches,
    records,
  ] = await Promise.all([
    hasFacilities
      ? db
          .select({
            id: schema.facility.id,
            code: schema.facility.code,
            name: schema.facility.name,
          })
          .from(schema.facility)
          .where(inArray(schema.facility.id, facilityIds))
          .orderBy(asc(schema.facility.name))
      : [],
    db
      .select({
        id: schema.wasteCategory.id,
        code: schema.wasteCategory.code,
        name: schema.wasteCategory.name,
        group: schema.wasteCategory.group,
        colorToken: schema.wasteCategory.colorToken,
      })
      .from(schema.wasteCategory)
      .where(eq(schema.wasteCategory.active, true))
      .orderBy(asc(schema.wasteCategory.sort), asc(schema.wasteCategory.name)),
    db
      .select({
        id: schema.container.id,
        name: schema.container.name,
        tareDag: schema.container.tareDag,
      })
      .from(schema.container)
      .where(eq(schema.container.active, true))
      .orderBy(asc(schema.container.name)),
    hasFacilities
      ? db
          .select({
            id: schema.serviceArea.id,
            facilityId: schema.serviceArea.facilityId,
            name: schema.serviceArea.name,
          })
          .from(schema.serviceArea)
          .where(
            and(
              inArray(schema.serviceArea.facilityId, facilityIds),
              eq(schema.serviceArea.active, true),
            ),
          )
          .orderBy(asc(schema.serviceArea.sort), asc(schema.serviceArea.name))
      : [],
    db
      .select({ id: schema.productType.id, name: schema.productType.name })
      .from(schema.productType)
      .where(eq(schema.productType.active, true))
      .orderBy(asc(schema.productType.sort), asc(schema.productType.name)),
    db
      .select({ id: schema.processType.id, name: schema.processType.name })
      .from(schema.processType)
      .where(eq(schema.processType.active, true))
      .orderBy(asc(schema.processType.sort), asc(schema.processType.name)),
    hasFacilities
      ? db
          .select({
            id: schema.partner.id,
            facilityId: schema.partner.facilityId,
            name: schema.partner.name,
            type: schema.partner.type,
          })
          .from(schema.partner)
          .where(
            and(
              inArray(schema.partner.facilityId, facilityIds),
              eq(schema.partner.active, true),
            ),
          )
          .orderBy(asc(schema.partner.sort), asc(schema.partner.name))
      : [],
    hasFacilities ? findOpenBatches(db, facilityIds) : [],
    recentRecords(db, user.id, since),
  ]);

  return {
    master: {
      facilities,
      categories,
      containers,
      serviceAreas,
      productTypes,
      processTypes,
      partners,
      openBatches,
    },
    records,
    serverTime: new Date().toISOString(),
  };
}

/** Running batches with their total input, so they can be finished offline. */
async function findOpenBatches(
  db: Db,
  facilityIds: string[],
): Promise<OpenBatch[]> {
  const rows = await db
    .select({
      id: schema.batch.id,
      facilityId: schema.batch.facilityId,
      processTypeId: schema.batch.processTypeId,
      startedAt: schema.batch.occurredAt,
      inputDag: sql<number>`coalesce(sum(${schema.batchInput.weightDag}), 0)::int`,
    })
    .from(schema.batch)
    .leftJoin(schema.batchInput, eq(schema.batchInput.batchId, schema.batch.id))
    .where(
      and(
        inArray(schema.batch.facilityId, facilityIds),
        eq(schema.batch.status, "berjalan"),
      ),
    )
    .groupBy(schema.batch.id)
    .orderBy(asc(schema.batch.occurredAt));
  return rows.map((r) => ({
    ...r,
    inputDag: Number(r.inputDag),
    startedAt: r.startedAt.toISOString(),
  }));
}

/** Tables of device-created records; each has the shared record columns. */
const RECORD_TABLES = [
  ["intake", schema.intake],
  ["residue_shipment", schema.residueShipment],
  ["distribution", schema.distribution],
  ["batch_start", schema.batch],
  ["loss", schema.lossRecord],
  ["stock_count", schema.stockCount],
  ["issue", schema.issue],
] as const satisfies readonly (readonly [SyncEntity, unknown])[];

/** Server status of the user's own records of every type, newest first. */
async function recentRecords(
  db: Db,
  userId: string,
  since: Date,
): Promise<RecordStatus[]> {
  const perTable = await Promise.all(
    RECORD_TABLES.map(async ([entity, t]) => {
      const rows = await db
        .select({
          id: t.id,
          validationStatus: t.validationStatus,
          dupFlag: t.dupFlag,
          version: t.version,
          occurredAt: t.occurredAt,
        })
        .from(t)
        .where(and(eq(t.recordedBy, userId), gte(t.occurredAt, since)))
        .orderBy(desc(t.occurredAt))
        .limit(RECENT_LIMIT);
      return rows.map((r) => ({ ...r, entity }));
    }),
  );
  return perTable
    .flat()
    .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
    .slice(0, RECENT_LIMIT)
    .map(({ occurredAt: _, ...r }) => r);
}

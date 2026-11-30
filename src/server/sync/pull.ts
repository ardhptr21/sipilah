import { and, asc, desc, eq, gte, inArray } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type { PullResponse } from "@/lib/sync-protocol";
import * as schema from "@/server/db/schema";
import type { SyncUser } from "./push";

// Sync pull (PRD §12.4): master data for the user's facilities + server status
// of the user's recent records. Small enough to send in full every time.

// biome-ignore lint/suspicious/noExplicitAny: any drizzle pg driver
type Db = PgDatabase<PgQueryResultHKT, typeof schema, any>;

const RECENT_DAYS = 14;

export async function buildPull(db: Db, user: SyncUser): Promise<PullResponse> {
  const facilityIds = [...new Set(user.memberships.map((m) => m.facilityId))];
  const since = new Date(Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000);

  const [facilities, categories, containers, serviceAreas, records] =
    await Promise.all([
      facilityIds.length
        ? db
            .select({
              id: schema.facility.id,
              code: schema.facility.code,
              name: schema.facility.name,
            })
            .from(schema.facility)
            .where(inArray(schema.facility.id, facilityIds))
            .orderBy(asc(schema.facility.name))
        : Promise.resolve([]),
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
        .orderBy(
          asc(schema.wasteCategory.sort),
          asc(schema.wasteCategory.name),
        ),
      db
        .select({
          id: schema.container.id,
          name: schema.container.name,
          tareDag: schema.container.tareDag,
        })
        .from(schema.container)
        .where(eq(schema.container.active, true))
        .orderBy(asc(schema.container.name)),
      facilityIds.length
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
        : Promise.resolve([]),
      db
        .select({
          id: schema.intake.id,
          validationStatus: schema.intake.validationStatus,
          dupFlag: schema.intake.dupFlag,
          version: schema.intake.version,
        })
        .from(schema.intake)
        .where(
          and(
            eq(schema.intake.recordedBy, user.id),
            gte(schema.intake.occurredAt, since),
          ),
        )
        .orderBy(desc(schema.intake.occurredAt))
        .limit(500),
    ]);

  return {
    master: { facilities, categories, containers, serviceAreas },
    records: records.map((r) => ({ ...r, entity: "intake" as const })),
    serverTime: new Date().toISOString(),
  };
}

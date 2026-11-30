import { eq, inArray } from "drizzle-orm";
import type { PartnerType } from "@/lib/partners";
import * as schema from "@/server/db/schema";
import type { Db } from "../types";

// Reference checks shared by entity handlers. Inactive master data is accepted on
// purpose: an offline device may hold a record made before an item was deactivated.

type GlobalTable =
  | typeof schema.wasteCategory
  | typeof schema.productType
  | typeof schema.processType;

/** True when every ID exists in a global master table. */
export async function allExist(
  db: Db,
  table: GlobalTable,
  ids: string[],
): Promise<boolean> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return true;
  const rows = await db
    .select({ id: table.id })
    .from(table)
    .where(inArray(table.id, unique));
  return rows.length === unique.length;
}

/** Error message, or null when the partner belongs to the facility and has an allowed type. */
export async function checkPartner(
  db: Db,
  partnerId: string,
  facilityId: string,
  allowed: readonly PartnerType[],
  messages: { missing: string; wrongType: string },
): Promise<string | null> {
  const [row] = await db
    .select({
      facilityId: schema.partner.facilityId,
      type: schema.partner.type,
    })
    .from(schema.partner)
    .where(eq(schema.partner.id, partnerId))
    .limit(1);
  if (!row || row.facilityId !== facilityId) return messages.missing;
  if (!allowed.includes(row.type)) return messages.wrongType;
  return null;
}

/** The batch's facility and status, or null if unknown. */
export async function findBatch(db: Db, batchId: string) {
  const [row] = await db
    .select({
      facilityId: schema.batch.facilityId,
      status: schema.batch.status,
      occurredAt: schema.batch.occurredAt,
    })
    .from(schema.batch)
    .where(eq(schema.batch.id, batchId))
    .limit(1);
  return row ?? null;
}

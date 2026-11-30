import type { RecordType } from "@/lib/records";
import * as schema from "@/server/db/schema";

/** Table behind each record type. All share id, facilityId, validation columns. */
export const RECORD_TABLE = {
  intake: schema.intake,
  batch: schema.batch,
  distribution: schema.distribution,
  residue_shipment: schema.residueShipment,
  loss: schema.lossRecord,
  stock_count: schema.stockCount,
} satisfies Record<RecordType, unknown>;

export type Actor = {
  id: string;
  isAdmin: boolean;
  memberships: { facilityId: string; role: string }[];
};

/** PJ of the facility (or a technical admin) may validate and decide corrections. */
export function canManage(actor: Actor, facilityId: string) {
  return (
    actor.isAdmin ||
    actor.memberships.some(
      (m) => m.facilityId === facilityId && m.role === "penanggung_jawab",
    )
  );
}

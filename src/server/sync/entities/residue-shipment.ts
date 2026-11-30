import { and, between, eq, ne } from "drizzle-orm";
import { RESIDUE_DESTINATION_TYPES } from "@/lib/partners";
import { residuePayloadSchema } from "@/lib/residue";
import * as schema from "@/server/db/schema";
import { aroundWindow, defineEntity } from "../types";

/** Residu ke TPA (PRD FK05). Leaves the facility once, at creation (§7.3). */
export const residueShipmentHandler = defineEntity({
  schema: residuePayloadSchema,

  async checkReferences(db, payload) {
    const [destination] = await db
      .select({
        facilityId: schema.partner.facilityId,
        type: schema.partner.type,
      })
      .from(schema.partner)
      .where(eq(schema.partner.id, payload.partnerId))
      .limit(1);
    if (!destination || destination.facilityId !== payload.facilityId) {
      return "Tujuan residu tidak terdaftar di TPS 3R ini.";
    }
    if (!RESIDUE_DESTINATION_TYPES.includes(destination.type)) {
      return "Tujuan residu harus TPA atau pengangkut.";
    }
    return null;
  },

  async apply(tx, { user, deviceId, opId }, payload) {
    const [from, to] = aroundWindow(payload.occurredAt);
    const [match] = await tx
      .select({ id: schema.residueShipment.id })
      .from(schema.residueShipment)
      .where(
        and(
          eq(schema.residueShipment.recordedBy, user.id),
          eq(schema.residueShipment.partnerId, payload.partnerId),
          eq(schema.residueShipment.weightDag, payload.weightDag),
          ne(schema.residueShipment.validationStatus, "dibatalkan"),
          between(schema.residueShipment.occurredAt, from, to),
        ),
      )
      .limit(1);

    const [row] = await tx
      .insert(schema.residueShipment)
      .values({
        id: payload.id,
        facilityId: payload.facilityId,
        occurredAt: new Date(payload.occurredAt),
        weightDag: payload.weightDag,
        method: payload.method,
        partnerId: payload.partnerId,
        staffName: payload.staffName,
        vehicle: payload.vehicle || null,
        note: payload.note || null,
        dupFlag: Boolean(match),
        recordedBy: user.id,
        deviceId,
        sourceOpId: opId,
      })
      .returning({
        id: schema.residueShipment.id,
        validationStatus: schema.residueShipment.validationStatus,
        dupFlag: schema.residueShipment.dupFlag,
        version: schema.residueShipment.version,
      });
    return row;
  },
});

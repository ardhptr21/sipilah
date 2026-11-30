import { and, between, eq, ne } from "drizzle-orm";
import { distributionPayloadSchema } from "@/lib/distribution";
import { PRODUCT_RECIPIENT_TYPES } from "@/lib/partners";
import * as schema from "@/server/db/schema";
import { aroundWindow, defineEntity } from "../types";
import { allExist, checkPartner } from "./refs";

/** Penyaluran produk (PRD FK04). Leaves the facility once, at creation (§7.3). */
export const distributionHandler = defineEntity({
  schema: distributionPayloadSchema,

  async checkReferences(db, payload) {
    if (!(await allExist(db, schema.productType, [payload.productTypeId]))) {
      return "Jenis produk tidak dikenal.";
    }
    return checkPartner(
      db,
      payload.partnerId,
      payload.facilityId,
      PRODUCT_RECIPIENT_TYPES,
      {
        missing: "Penerima tidak terdaftar di TPS 3R ini.",
        wrongType: "Penerima produk harus pengepul atau bank sampah.",
      },
    );
  },

  async apply(tx, { user, deviceId, opId }, payload) {
    const t = schema.distribution;
    const [from, to] = aroundWindow(payload.occurredAt);
    const [match] = await tx
      .select({ id: t.id })
      .from(t)
      .where(
        and(
          eq(t.recordedBy, user.id),
          eq(t.partnerId, payload.partnerId),
          eq(t.productTypeId, payload.productTypeId),
          eq(t.weightDag, payload.weightDag),
          ne(t.validationStatus, "dibatalkan"),
          between(t.occurredAt, from, to),
        ),
      )
      .limit(1);

    const [row] = await tx
      .insert(t)
      .values({
        id: payload.id,
        facilityId: payload.facilityId,
        occurredAt: new Date(payload.occurredAt),
        productTypeId: payload.productTypeId,
        partnerId: payload.partnerId,
        weightDag: payload.weightDag,
        method: payload.method,
        note: payload.note || null,
        dupFlag: Boolean(match),
        recordedBy: user.id,
        deviceId,
        sourceOpId: opId,
      })
      .returning({
        id: t.id,
        validationStatus: t.validationStatus,
        dupFlag: t.dupFlag,
        version: t.version,
      });
    return row;
  },
});

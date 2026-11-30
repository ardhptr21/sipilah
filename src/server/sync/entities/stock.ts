import { and, eq, inArray } from "drizzle-orm";
import { lossPayloadSchema, stockCountPayloadSchema } from "@/lib/stock";
import * as schema from "@/server/db/schema";
import { defineEntity } from "../types";
import { allExist } from "./refs";

/** Susut (PRD §7.3): explicit, with a reason; never created to close a balance. */
export const lossHandler = defineEntity({
  schema: lossPayloadSchema,

  async checkReferences() {
    return null;
  },

  async apply(tx, { user, deviceId, opId }, payload) {
    const t = schema.lossRecord;
    const [row] = await tx
      .insert(t)
      .values({
        id: payload.id,
        facilityId: payload.facilityId,
        occurredAt: new Date(payload.occurredAt),
        weightDag: payload.weightDag,
        method: payload.method,
        reason: payload.reason,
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

/** Stok opname (PRD FK06 input): physical stock of every bucket at one moment. */
export const stockCountHandler = defineEntity({
  schema: stockCountPayloadSchema,

  async checkReferences(db, payload) {
    const categoryIds = payload.lines.flatMap((l) =>
      l.categoryId ? [l.categoryId] : [],
    );
    const productIds = payload.lines.flatMap((l) =>
      l.productTypeId ? [l.productTypeId] : [],
    );
    const batchIds = [
      ...new Set(payload.lines.flatMap((l) => (l.batchId ? [l.batchId] : []))),
    ];
    if (!(await allExist(db, schema.wasteCategory, categoryIds))) {
      return "Kategori tidak dikenal.";
    }
    if (!(await allExist(db, schema.productType, productIds))) {
      return "Jenis produk tidak dikenal.";
    }
    if (batchIds.length > 0) {
      const found = await db
        .select({ id: schema.batch.id })
        .from(schema.batch)
        .where(
          and(
            inArray(schema.batch.id, batchIds),
            eq(schema.batch.facilityId, payload.facilityId),
          ),
        );
      if (found.length !== batchIds.length) {
        return "Batch tidak ditemukan di TPS 3R ini.";
      }
    }
    return null;
  },

  async apply(tx, { user, deviceId, opId }, payload) {
    const t = schema.stockCount;
    const [row] = await tx
      .insert(t)
      .values({
        id: payload.id,
        facilityId: payload.facilityId,
        occurredAt: new Date(payload.occurredAt),
        note: payload.note || null,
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
    if (payload.lines.length > 0) {
      await tx
        .insert(schema.stockCountLine)
        .values(payload.lines.map((l) => ({ ...l, stockCountId: payload.id })));
    }
    return row;
  },
});

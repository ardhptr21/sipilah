import { and, eq } from "drizzle-orm";
import { batchFinishPayloadSchema, batchStartPayloadSchema } from "@/lib/batch";
import * as schema from "@/server/db/schema";
import { defineEntity, OpRejected } from "../types";
import { allExist, findBatch } from "./refs";

const statusColumns = {
  id: schema.batch.id,
  validationStatus: schema.batch.validationStatus,
  dupFlag: schema.batch.dupFlag,
  version: schema.batch.version,
};

/** Mulai olah (PRD FK03): inputs move from `bahan` into `proses`. */
export const batchStartHandler = defineEntity({
  schema: batchStartPayloadSchema,

  async checkReferences(db, payload) {
    if (!(await allExist(db, schema.processType, [payload.processTypeId]))) {
      return "Jenis proses tidak dikenal.";
    }
    const categoryIds = payload.inputs.map((i) => i.categoryId);
    if (!(await allExist(db, schema.wasteCategory, categoryIds))) {
      return "Kategori bahan tidak dikenal.";
    }
    return null;
  },

  async apply(tx, { user, deviceId, opId }, payload) {
    const [row] = await tx
      .insert(schema.batch)
      .values({
        id: payload.id,
        facilityId: payload.facilityId,
        occurredAt: new Date(payload.occurredAt),
        processTypeId: payload.processTypeId,
        note: payload.note || null,
        recordedBy: user.id,
        deviceId,
        sourceOpId: opId,
      })
      .returning(statusColumns);
    await tx.insert(schema.batchInput).values(
      payload.inputs.map((input) => ({
        batchId: payload.id,
        categoryId: input.categoryId,
        weightDag: input.weightDag,
        method: input.method,
      })),
    );
    return row;
  },
});

/**
 * Selesai olah (PRD FK03): products and residue move from `proses` into their
 * buckets (internal, never counted as output); the loss leaves with a reason.
 * A batch can span periods: each movement keeps its own timestamp.
 */
export const batchFinishHandler = defineEntity({
  schema: batchFinishPayloadSchema,

  async checkReferences(db, payload) {
    const found = await findBatch(db, payload.id);
    if (!found || found.facilityId !== payload.facilityId) {
      return "Batch tidak ditemukan di TPS 3R ini.";
    }
    if (found.status !== "berjalan") {
      return "Batch ini sudah selesai atau dibatalkan.";
    }
    if (new Date(payload.occurredAt) < found.occurredAt) {
      return "Waktu selesai lebih awal dari waktu mulai batch.";
    }
    const productIds = payload.products.map((p) => p.productTypeId);
    if (!(await allExist(db, schema.productType, productIds))) {
      return "Jenis produk tidak dikenal.";
    }
    return null;
  },

  async apply(tx, { user, deviceId, opId }, payload) {
    const endedAt = new Date(payload.occurredAt);
    // Guarded update: only a running batch can be finished, exactly once.
    const [row] = await tx
      .update(schema.batch)
      .set({
        status: "selesai",
        endedAt,
        finishedBy: user.id,
        finishNote: payload.note || null,
        finishOpId: opId,
      })
      .where(
        and(
          eq(schema.batch.id, payload.id),
          eq(schema.batch.status, "berjalan"),
        ),
      )
      .returning(statusColumns);
    if (!row) throw new OpRejected("Batch ini sudah selesai atau dibatalkan.");

    const outputs = [
      ...payload.products.map((p) => ({
        batchId: payload.id,
        kind: "produk" as const,
        productTypeId: p.productTypeId,
        weightDag: p.weightDag,
        method: p.method,
      })),
      ...(payload.residue
        ? [
            {
              batchId: payload.id,
              kind: "residu" as const,
              productTypeId: null,
              weightDag: payload.residue.weightDag,
              method: payload.residue.method,
            },
          ]
        : []),
    ];
    if (outputs.length > 0) await tx.insert(schema.batchOutput).values(outputs);

    if (payload.loss) {
      await tx.insert(schema.lossRecord).values({
        id: payload.loss.id,
        facilityId: payload.facilityId,
        occurredAt: endedAt,
        weightDag: payload.loss.weightDag,
        method: payload.loss.method,
        reason: payload.loss.reason,
        batchId: payload.id,
        recordedBy: user.id,
        deviceId,
        sourceOpId: opId,
      });
    }
    return row;
  },
});

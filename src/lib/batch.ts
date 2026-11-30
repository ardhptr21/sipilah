import { z } from "zod";
import { MAX_LOAD_DAG, MEASURE_METHODS } from "./intake";

// Batch pengolahan (PRD FK03). Two offline ops: start (inputs leave `bahan`)
// and finish (products, residue and loss leave `proses`).

const weight = (label: string) =>
  z
    .int({ error: `Isi berat ${label}.` })
    .min(1, `Berat ${label} harus lebih dari 0.`)
    .max(MAX_LOAD_DAG, "Berat terlalu besar. Periksa angkanya.");

export const MAX_BATCH_LINES = 20;

export const batchStartPayloadSchema = z.object({
  id: z.uuid(),
  facilityId: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
  processTypeId: z.uuid({ error: "Pilih jenis proses." }),
  inputs: z
    .array(
      z.object({
        categoryId: z.uuid({ error: "Pilih kategori bahan." }),
        weightDag: weight("bahan"),
        method: z.enum(MEASURE_METHODS),
      }),
    )
    .min(1, "Tambahkan minimal satu bahan.")
    .max(MAX_BATCH_LINES, `Maksimal ${MAX_BATCH_LINES} baris bahan.`),
  note: z.string().trim().max(500).nullable(),
});

export type BatchStartPayload = z.infer<typeof batchStartPayloadSchema>;

export const batchFinishPayloadSchema = z
  .object({
    /** The batch being finished (also the record this op updates). */
    id: z.uuid(),
    facilityId: z.uuid(),
    occurredAt: z.iso.datetime({ offset: true }),
    products: z
      .array(
        z.object({
          productTypeId: z.uuid({ error: "Pilih jenis produk." }),
          weightDag: weight("produk"),
          method: z.enum(MEASURE_METHODS),
        }),
      )
      .max(MAX_BATCH_LINES, `Maksimal ${MAX_BATCH_LINES} baris produk.`),
    residue: z
      .object({ weightDag: weight("residu"), method: z.enum(MEASURE_METHODS) })
      .nullable(),
    loss: z
      .object({
        /** Device-generated ID of the loss record. */
        id: z.uuid(),
        weightDag: weight("susut"),
        method: z.enum(MEASURE_METHODS),
        reason: z
          .string()
          .trim()
          .min(3, "Tulis alasan susut, mis. susut kadar air."),
      })
      .nullable(),
    note: z.string().trim().max(500).nullable(),
  })
  .refine((v) => v.products.length > 0 || v.residue || v.loss, {
    path: ["products"],
    message: "Isi minimal satu hasil: produk, residu, atau susut.",
  });

export type BatchFinishPayload = z.infer<typeof batchFinishPayloadSchema>;

export const BATCH_STATUS_LABEL: Record<string, string> = {
  berjalan: "Berjalan",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

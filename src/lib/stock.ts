import { z } from "zod";
import { MAX_LOAD_DAG, MEASURE_METHODS } from "./intake";

// Stok opname and susut (PRD §7.3–7.4, FK06 inputs).

export const STOCK_BUCKETS = ["bahan", "proses", "produk", "residu"] as const;
export type StockBucket = (typeof STOCK_BUCKETS)[number];

export const BUCKET_LABEL: Record<StockBucket, string> = {
  bahan: "Bahan (belum diolah)",
  proses: "Dalam proses",
  produk: "Produk siap salur",
  residu: "Residu menunggu angkut",
};

/** 100 000 kg: a whole facility's stock, still catches extra-zero typos. */
export const MAX_STOCK_DAG = 10_000_000;

const stockLineSchema = z
  .object({
    bucket: z.enum(STOCK_BUCKETS),
    categoryId: z.uuid().nullable(),
    productTypeId: z.uuid().nullable(),
    batchId: z.uuid().nullable(),
    weightDag: z
      .int()
      .min(0, "Berat tidak boleh negatif.")
      .max(MAX_STOCK_DAG, "Berat terlalu besar. Periksa angkanya."),
    method: z.enum(MEASURE_METHODS),
  })
  .refine(
    (l) =>
      (l.bucket === "bahan") === Boolean(l.categoryId) &&
      (l.bucket === "produk") === Boolean(l.productTypeId) &&
      (l.bucket === "proses") === Boolean(l.batchId),
    { message: "Baris stok tidak lengkap." },
  );

export const stockCountPayloadSchema = z.object({
  id: z.uuid(),
  facilityId: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
  /** Blank fields are counted as 0 and not sent; an empty facility has no lines. */
  lines: z.array(stockLineSchema).max(200),
  note: z.string().trim().max(500).nullable(),
});

export type StockCountPayload = z.infer<typeof stockCountPayloadSchema>;
export type StockLine = StockCountPayload["lines"][number];

export const lossPayloadSchema = z.object({
  id: z.uuid(),
  facilityId: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
  weightDag: z
    .int({ error: "Isi berat susut." })
    .min(1, "Berat susut harus lebih dari 0.")
    .max(MAX_LOAD_DAG, "Berat terlalu besar. Periksa angkanya."),
  method: z.enum(MEASURE_METHODS),
  reason: z
    .string()
    .trim()
    .min(3, "Tulis alasan susut, mis. tumpah saat dipindah.")
    .max(200, "Alasan maksimal 200 karakter."),
});

export type LossPayload = z.infer<typeof lossPayloadSchema>;

import { z } from "zod";
import { MAX_LOAD_DAG, MEASURE_METHODS } from "./intake";

// Server-side record types (one per table), as opposed to sync op entities
// (`batch_start` / `batch_finish` both act on `batch`). PRD FK09.

export const RECORD_TYPES = [
  "intake",
  "batch",
  "distribution",
  "residue_shipment",
  "loss",
  "stock_count",
] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

export const RECORD_LABEL: Record<RecordType, string> = {
  intake: "Penerimaan",
  batch: "Batch olah",
  distribution: "Penyaluran",
  residue_shipment: "Residu ke TPA",
  loss: "Susut",
  stock_count: "Stok opname",
};

export const VALIDATION_STATUSES = [
  "menunggu_validasi",
  "tervalidasi",
  "ditolak",
  "dibatalkan",
] as const;
export type ValidationStatus = (typeof VALIDATION_STATUSES)[number];

export const VALIDATION_LABEL: Record<ValidationStatus, string> = {
  menunggu_validasi: "Menunggu validasi",
  tervalidasi: "Tervalidasi",
  ditolak: "Ditolak",
  dibatalkan: "Dibatalkan",
};

export const VALIDATION_ACTIONS = ["validasi", "tolak", "batalkan"] as const;
export type ValidationAction = (typeof VALIDATION_ACTIONS)[number];

/** Allowed transitions. Cancelled is final; records are never deleted (§7.5). */
export const TRANSITIONS: Record<
  ValidationAction,
  {
    from: readonly ValidationStatus[];
    to: ValidationStatus;
    needsReason: boolean;
  }
> = {
  validasi: {
    from: ["menunggu_validasi", "ditolak"],
    to: "tervalidasi",
    needsReason: false,
  },
  tolak: { from: ["menunggu_validasi"], to: "ditolak", needsReason: true },
  batalkan: {
    from: ["menunggu_validasi", "tervalidasi", "ditolak"],
    to: "dibatalkan",
    needsReason: true,
  },
};

// ── Corrections ─────────────────────────────────────────────────────────

const kg = z
  .int()
  .min(1, "Berat harus lebih dari 0.")
  .max(MAX_LOAD_DAG, "Berat terlalu besar.");
const note = z.string().trim().max(500).nullable();

/** Fields a correction may change, per record type. Batches and stock counts are cancelled and re-recorded instead. */
export const CORRECTION_SCHEMAS = {
  intake: z
    .object({
      grossDag: kg,
      tareDag: z.int().min(0, "Tara tidak boleh negatif."),
      categoryId: z.uuid(),
      method: z.enum(MEASURE_METHODS),
      note,
    })
    .refine((v) => v.tareDag <= v.grossDag, {
      path: ["tareDag"],
      message: "Tara lebih besar dari berat kotor.",
    }),
  distribution: z.object({
    weightDag: kg,
    method: z.enum(MEASURE_METHODS),
    note,
  }),
  residue_shipment: z.object({
    weightDag: kg,
    method: z.enum(MEASURE_METHODS),
    note,
  }),
  loss: z.object({
    weightDag: kg,
    method: z.enum(MEASURE_METHODS),
    reason: z.string().trim().min(3, "Tulis alasan susut.").max(200),
  }),
} as const;

export type CorrectableType = keyof typeof CORRECTION_SCHEMAS;
export const CORRECTABLE_TYPES = Object.keys(
  CORRECTION_SCHEMAS,
) as CorrectableType[];

export function isCorrectable(type: string): type is CorrectableType {
  return type in CORRECTION_SCHEMAS;
}

export const CORRECTION_STATUS_LABEL: Record<string, string> = {
  menunggu: "Menunggu keputusan",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
  konflik: "Konflik versi",
};

/**
 * Clock skew (PRD §7.2): the device said the event happened more than 5 minutes
 * after the server received it, so the device clock is ahead. The record is
 * kept but flagged for the PJ, because its period may be wrong.
 */
export const CLOCK_SKEW_MS = 5 * 60 * 1000;

export function isClockSkewed(occurredAt: Date, receivedAt: Date) {
  return occurredAt.getTime() > receivedAt.getTime() + CLOCK_SKEW_MS;
}

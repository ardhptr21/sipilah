import { z } from "zod";

// Shared intake (penerimaan) schema — the same rules run on the device and the
// server (PRD FK02, FK09). Weights are integer dekagrams (§7.1).

export const MEASURE_METHODS = ["ditimbang", "perkiraan"] as const;
export type MeasureMethod = (typeof MEASURE_METHODS)[number];

export const METHOD_LABEL: Record<MeasureMethod, string> = {
  ditimbang: "Ditimbang",
  perkiraan: "Perkiraan",
};

/** 10 000 kg per load is far above any TPS 3R delivery; catches typos like 15000 → 1500000. */
export const MAX_LOAD_DAG = 1_000_000;

export const intakePayloadSchema = z
  .object({
    id: z.uuid(),
    facilityId: z.uuid(),
    occurredAt: z.iso.datetime({ offset: true }),
    serviceAreaId: z.uuid({ error: "Pilih wilayah asal." }),
    categoryId: z.uuid({ error: "Pilih kategori sampah." }),
    containerId: z.uuid().nullable(),
    grossDag: z
      .int({ error: "Isi berat kotor." })
      .min(1, "Berat kotor harus lebih dari 0.")
      .max(MAX_LOAD_DAG, "Berat kotor terlalu besar. Periksa angkanya."),
    tareDag: z.int().min(0, "Tara tidak boleh negatif."),
    method: z.enum(MEASURE_METHODS),
    note: z.string().trim().max(500).nullable(),
  })
  .refine((v) => v.tareDag <= v.grossDag, {
    path: ["tareDag"],
    message: "Tara lebih besar dari berat kotor. Periksa angka timbangan.",
  });

export type IntakePayload = z.infer<typeof intakePayloadSchema>;

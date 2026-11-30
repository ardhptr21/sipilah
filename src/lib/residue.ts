import { z } from "zod";
import { MAX_LOAD_DAG, MEASURE_METHODS } from "./intake";

// Residu ke TPA (PRD FK05). Same rules on the device and the server.

export const residuePayloadSchema = z.object({
  id: z.uuid(),
  facilityId: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
  partnerId: z.uuid({ error: "Pilih tujuan residu." }),
  weightDag: z
    .int({ error: "Isi berat residu." })
    .min(1, "Berat residu harus lebih dari 0.")
    .max(MAX_LOAD_DAG, "Berat terlalu besar. Periksa angkanya."),
  method: z.enum(MEASURE_METHODS),
  staffName: z
    .string()
    .trim()
    .min(2, "Isi nama petugas pengangkut.")
    .max(80, "Nama terlalu panjang."),
  vehicle: z.string().trim().max(40, "Maksimal 40 karakter.").nullable(),
  note: z.string().trim().max(500).nullable(),
});

export type ResiduePayload = z.infer<typeof residuePayloadSchema>;

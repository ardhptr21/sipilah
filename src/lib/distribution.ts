import { z } from "zod";
import { MAX_LOAD_DAG, MEASURE_METHODS } from "./intake";

// Penyaluran produk (PRD FK04). Same rules on the device and the server.

export const distributionPayloadSchema = z.object({
  id: z.uuid(),
  facilityId: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
  productTypeId: z.uuid({ error: "Pilih jenis produk." }),
  partnerId: z.uuid({ error: "Pilih penerima." }),
  weightDag: z
    .int({ error: "Isi berat produk." })
    .min(1, "Berat harus lebih dari 0.")
    .max(MAX_LOAD_DAG, "Berat terlalu besar. Periksa angkanya."),
  method: z.enum(MEASURE_METHODS),
  note: z.string().trim().max(500).nullable(),
});

export type DistributionPayload = z.infer<typeof distributionPayloadSchema>;

export const DELIVERY_STATUS_LABEL: Record<string, string> = {
  menunggu_konfirmasi: "Menunggu konfirmasi",
  diterima: "Diterima",
  ditolak_penerima: "Ditolak penerima",
};

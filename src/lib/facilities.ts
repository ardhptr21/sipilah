import { z } from "zod";

// Facility (TPS 3R) master record, maintained by admins (PRD FK12).

const optional = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter.`)
    .transform((v) => v || null);

export const facilitySchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z0-9][A-Z0-9-]{2,19}$/,
      "Kode 3–20 huruf/angka/tanda hubung, mis. TPS3R-TEMBALANG.",
    ),
  name: z.string().trim().min(3, "Nama minimal 3 karakter.").max(80),
  kelurahan: optional(60, "Kelurahan"),
  address: optional(200, "Alamat"),
});

export type FacilityInput = z.infer<typeof facilitySchema>;

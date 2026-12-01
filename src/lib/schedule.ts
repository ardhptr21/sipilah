import { z } from "zod";

// Service schedule (PRD FK11 /jadwal). Weekday: 1 = Senin … 7 = Minggu (ISO).

export const WEEKDAY_LABEL: Record<number, string> = {
  1: "Senin",
  2: "Selasa",
  3: "Rabu",
  4: "Kamis",
  5: "Jumat",
  6: "Sabtu",
  7: "Minggu",
};

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam format HH:MM, mis. 07:00.");

export const scheduleSchema = z
  .object({
    serviceAreaId: z.uuid({ error: "Pilih wilayah." }),
    weekday: z.coerce.number().int().min(1).max(7),
    startTime: time,
    endTime: time,
    note: z
      .string()
      .trim()
      .max(120, "Catatan maksimal 120 karakter.")
      .transform((v) => v || null),
  })
  .refine((v) => v.startTime < v.endTime, {
    path: ["endTime"],
    message: "Jam selesai harus setelah jam mulai.",
  });

// Facility closures (PRD §7.2, FK12): days the TPS 3R does not operate.
export const closureSchema = z.object({
  facilityId: z.uuid({ error: "Pilih TPS 3R." }),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal.")
    .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), {
      message: "Tanggal tidak valid.",
    }),
  reason: z
    .string()
    .trim()
    .min(3, "Tulis alasan tutup, mis. libur nasional.")
    .max(120, "Alasan maksimal 120 karakter."),
});

/** Stable anchor for an area on /jadwal (QR posters link straight to it). */
export function areaSlug(facility: string, area: string) {
  return `${facility}-${area}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

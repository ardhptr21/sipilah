import { z } from "zod";

// Kendala operasional (PRD FK07). Shared by the offline form and the server.

export const ISSUE_TYPES = [
  "mesin_rusak",
  "timbangan_bermasalah",
  "petugas_kurang",
  "sampah_tidak_terpilah",
  "listrik_padam",
  "armada_terlambat",
  "lainnya",
] as const;
export type IssueType = (typeof ISSUE_TYPES)[number];

export const ISSUE_TYPE_LABEL: Record<IssueType, string> = {
  mesin_rusak: "Mesin rusak",
  timbangan_bermasalah: "Timbangan bermasalah",
  petugas_kurang: "Petugas kurang",
  sampah_tidak_terpilah: "Sampah tidak terpilah",
  listrik_padam: "Listrik padam",
  armada_terlambat: "Armada terlambat",
  lainnya: "Lainnya",
};

export const SEVERITIES = ["rendah", "sedang", "tinggi"] as const;
export type Severity = (typeof SEVERITIES)[number];
export const SEVERITY_LABEL: Record<Severity, string> = {
  rendah: "Rendah",
  sedang: "Sedang",
  tinggi: "Tinggi",
};

export const ISSUE_STATUSES = [
  "dilaporkan",
  "diverifikasi",
  "ditangani",
  "selesai",
] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export const ISSUE_STATUS_LABEL: Record<IssueStatus, string> = {
  dilaporkan: "Dilaporkan",
  diverifikasi: "Diverifikasi",
  ditangani: "Ditangani",
  selesai: "Selesai",
};

/** The only allowed move from each status (one step forward, never back). */
export const NEXT_STATUS: Record<IssueStatus, IssueStatus | null> = {
  dilaporkan: "diverifikasi",
  diverifikasi: "ditangani",
  ditangani: "selesai",
  selesai: null,
};

export const issuePayloadSchema = z.object({
  id: z.uuid(),
  facilityId: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
  type: z.enum(ISSUE_TYPES, { error: "Pilih jenis kendala." }),
  severity: z.enum(SEVERITIES, { error: "Pilih tingkat dampak." }),
  impact: z
    .string()
    .trim()
    .min(5, "Jelaskan dampaknya (minimal 5 karakter).")
    .max(500, "Maksimal 500 karakter."),
});

export type IssuePayload = z.infer<typeof issuePayloadSchema>;

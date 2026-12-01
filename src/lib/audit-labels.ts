import { RECORD_LABEL } from "./records";

// Human labels for audit rows (PRD FK09, /app/audit). Unknown keys fall back to
// the raw value so a new action never breaks the viewer.

export const AUDIT_ENTITY_LABEL: Record<string, string> = {
  ...RECORD_LABEL,
  issue: "Kendala",
  facility: "TPS 3R",
  user: "Akun",
  master_category: "Kategori",
  master_container: "Wadah",
  master_area: "Wilayah",
  master_product: "Jenis produk",
  master_process: "Jenis proses",
  master_partner: "Mitra",
  master_schedule: "Jadwal",
  master_closure: "Hari tutup",
};

export const AUDIT_ACTION_LABEL: Record<string, string> = {
  buat: "Dibuat",
  ubah: "Diubah",
  mulai: "Batch dimulai",
  selesai: "Batch selesai",
  lapor: "Dilaporkan",
  validasi: "Divalidasi",
  tolak: "Ditolak",
  batalkan: "Dibatalkan",
  koreksi_diajukan: "Koreksi diajukan",
  koreksi_disetujui: "Koreksi disetujui",
  koreksi_ditolak: "Koreksi ditolak",
  koreksi_konflik: "Koreksi konflik versi",
  konfirmasi_penerima: "Konfirmasi penerima",
  unggah_bukti: "Bukti diunggah",
  status_diverifikasi: "Kendala diverifikasi",
  status_ditangani: "Kendala ditangani",
  status_selesai: "Kendala selesai",
  aktifkan: "Diaktifkan",
  nonaktifkan: "Dinonaktifkan",
  hapus: "Dihapus permanen",
};

export const auditEntityLabel = (t: string) => AUDIT_ENTITY_LABEL[t] ?? t;
export const auditActionLabel = (a: string) => AUDIT_ACTION_LABEL[a] ?? a;

/** Compact display of a snapshot value (weights in kg, the rest as text). */
export function auditValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (field.endsWith("Dag") && typeof value === "number") {
    return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(value / 100)} kg`;
  }
  if (typeof value === "boolean") return value ? "ya" : "tidak";
  if (typeof value === "object") {
    const text = JSON.stringify(value);
    return text.length > 120 ? `${text.slice(0, 117)}…` : text;
  }
  return String(value);
}

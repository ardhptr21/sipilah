import { formatKg } from "./weight";

// Display helpers for record field values (corrections, audit diffs).

export const FIELD_LABEL: Record<string, string> = {
  grossDag: "Berat kotor",
  tareDag: "Tara",
  weightDag: "Berat",
  categoryId: "Kategori",
  method: "Cara ukur",
  note: "Catatan",
  reason: "Alasan susut",
};

export function formatValue(
  key: string,
  value: unknown,
  names: Record<string, string>,
) {
  if (value === null || value === undefined || value === "") return "—";
  if (key.endsWith("Dag") && typeof value === "number") {
    return `${formatKg(value)} kg`;
  }
  if (key.endsWith("Id")) return names[String(value)] ?? "?";
  return String(value);
}

import { formatDateTime } from "@/lib/format";
import type { Period } from "@/lib/period";
import { RECORD_LABEL, RECORD_TYPES, VALIDATION_LABEL } from "@/lib/records";
import { formatKg } from "@/lib/weight";
import { listRecords } from "@/server/records/list";
import type { Db } from "@/server/sync/types";

// Period CSV (PRD FK08). Validated only by default, so its totals equal the
// dashboard's (gate M03, tested in csv.integration.test.ts). `;` separator,
// decimal comma and a BOM so it opens cleanly in Excel with Indonesian settings.
// Free of "server-only" for tests; the route handler authorizes.

export const MAX_ROWS = 20_000;

export const CSV_HEADER = [
  "jenis",
  "waktu_wib",
  "berat_kg",
  "metode",
  "ringkasan",
  "rincian",
  "status_validasi",
  "dicatat_oleh",
  "versi",
  "kemungkinan_ganda",
  "jam_perangkat_maju",
  "id",
] as const;

function cell(value: string | number) {
  const s = String(value);
  return /[;"\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export async function buildPeriodCsv(
  db: Db,
  options: { facilityId: string; period: Period; all: boolean },
): Promise<{ csv: string; rows: number; truncated: boolean }> {
  const { facilityId, period, all } = options;
  const rows = await listRecords(db, {
    facilityIds: [facilityId],
    types: [...RECORD_TYPES],
    statuses: all ? undefined : ["tervalidasi"],
    since: period.from,
    until: new Date(period.to.getTime() - 1),
    limit: MAX_ROWS + 1,
  });
  const truncated = rows.length > MAX_ROWS;
  const shown = truncated ? rows.slice(0, MAX_ROWS) : rows;
  const lines = [
    CSV_HEADER.join(";"),
    ...shown
      .slice()
      .reverse()
      .map((r) =>
        [
          RECORD_LABEL[r.type],
          formatDateTime(r.occurredAt),
          r.weightDag === null ? "" : formatKg(r.weightDag),
          r.method ?? "",
          r.summary,
          r.detail,
          VALIDATION_LABEL[r.validationStatus],
          r.recordedByName,
          r.version,
          r.dupFlag ? "ya" : "",
          r.clockSkew ? "ya" : "",
          r.id,
        ]
          .map(cell)
          .join(";"),
      ),
  ];
  return {
    csv: `﻿${lines.join("\r\n")}\r\n`,
    rows: shown.length,
    truncated,
  };
}

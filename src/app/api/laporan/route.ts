import { z } from "zod";
import { formatDateTime } from "@/lib/format";
import { parsePeriod } from "@/lib/period";
import { RECORD_LABEL, RECORD_TYPES, VALIDATION_LABEL } from "@/lib/records";
import { MONITOR_ROLES } from "@/lib/roles";
import { formatKg } from "@/lib/weight";
import { authorizeRequest } from "@/server/auth/session";
import { db } from "@/server/db";
import { listRecords } from "@/server/records/list";

// GET /api/laporan?tps=…&periode=minggu|bulan&tanggal=YYYY-MM-DD[&status=semua]
// CSV of the period's records (PRD FK08). Validated only by default, so the file
// matches the dashboard. `;` separator + decimal comma + BOM: opens cleanly in
// Excel with Indonesian regional settings.

const MAX_ROWS = 20_000;

function cell(value: string | number) {
  const s = String(value);
  return /[;"\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const facilityId = url.searchParams.get("tps") ?? "";
  if (!z.uuid().safeParse(facilityId).success) {
    return Response.json(
      { error: "Parameter tps tidak valid." },
      { status: 400 },
    );
  }
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const allowed =
    auth.user.isAdmin ||
    auth.user.memberships.some(
      (m) =>
        m.facilityId === facilityId &&
        (MONITOR_ROLES as readonly string[]).includes(m.role),
    );
  if (!allowed) {
    return Response.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const period = parsePeriod(
    url.searchParams.get("periode") ?? undefined,
    url.searchParams.get("tanggal") ?? undefined,
  );
  const all = url.searchParams.get("status") === "semua";
  const rows = await listRecords(db, {
    facilityIds: [facilityId],
    types: [...RECORD_TYPES],
    statuses: all ? undefined : ["tervalidasi"],
    since: period.from,
    until: new Date(period.to.getTime() - 1),
    limit: MAX_ROWS,
  });

  const header = [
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
    "id",
  ];
  const lines = [
    header.join(";"),
    ...rows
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
          r.id,
        ]
          .map(cell)
          .join(";"),
      ),
  ];
  const filename = `sipilah-${period.kind}-${period.key}${all ? "-semua" : ""}.csv`;
  return new Response(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

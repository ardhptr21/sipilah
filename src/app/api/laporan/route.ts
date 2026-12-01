import { z } from "zod";
import { canReadReports } from "@/lib/access";
import { parsePeriod } from "@/lib/period";
import { authorizeRequest } from "@/server/auth/session";
import { db } from "@/server/db";
import { buildPeriodCsv } from "@/server/reports/csv";

// GET /api/laporan?tps=…&periode=minggu|bulan&tanggal=YYYY-MM-DD[&status=semua]
// CSV of the period's records (PRD FK08); built by @/server/reports/csv.

export async function GET(request: Request) {
  // Authenticate first: anonymous callers learn nothing, not even about params.
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  const facilityId = url.searchParams.get("tps") ?? "";
  if (!z.uuid().safeParse(facilityId).success) {
    return Response.json(
      { error: "Parameter tps tidak valid." },
      { status: 400 },
    );
  }
  if (!canReadReports(auth.user, facilityId)) {
    return Response.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const period = parsePeriod(
    url.searchParams.get("periode") ?? undefined,
    url.searchParams.get("tanggal") ?? undefined,
  );
  const all = url.searchParams.get("status") === "semua";
  const { csv, truncated } = await buildPeriodCsv(db, {
    facilityId,
    period,
    all,
  });
  if (truncated) {
    return Response.json(
      { error: "Terlalu banyak baris. Pilih periode mingguan." },
      { status: 413 },
    );
  }
  const filename = `sipilah-${period.kind}-${period.key}${all ? "-semua" : ""}.csv`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { residueRatio } from "@/lib/balance";
import { operatingDays, periodOf, shiftPeriod } from "@/lib/period";
import { closureDates, periodTotals } from "@/server/dashboard";
import { db } from "@/server/db";
import * as schema from "@/server/db/schema";

// Data for public pages (PRD FK11). Aggregates only, validated records only, no
// personal data. Cached for an hour; callers must await `connection()` first so
// nothing touches the database at build time.

export type MonthlyResult = {
  label: string;
  days: number;
  masukDag: number;
  produkDag: number;
  residuDag: number;
  ratio: number | null;
};

export type FacilityResults = {
  facilityId: string;
  name: string;
  kelurahan: string | null;
  months: MonthlyResult[];
};

const MONTHS = 3;

export async function publicResults(): Promise<{
  facilities: FacilityResults[];
  generatedAt: string;
}> {
  "use cache";
  cacheLife("hours");
  cacheTag("hasil");

  const facilities = await db
    .select({
      id: schema.facility.id,
      name: schema.facility.name,
      kelurahan: schema.facility.kelurahan,
    })
    .from(schema.facility)
    .where(eq(schema.facility.active, true))
    .orderBy(asc(schema.facility.name));

  const current = periodOf("bulan", new Date());
  const periods = Array.from({ length: MONTHS }, (_, i) =>
    shiftPeriod(current, -i),
  );

  const out: FacilityResults[] = [];
  for (const f of facilities) {
    const months: MonthlyResult[] = [];
    for (const p of periods) {
      const [{ totals }, closures] = await Promise.all([
        periodTotals(db, f.id, p),
        closureDates(db, f.id, p),
      ]);
      const elapsed = operatingDays(p, closures).operating;
      months.push({
        label: p.label,
        days: elapsed,
        masukDag: totals.masuk,
        produkDag: totals.produkKeluar,
        residuDag: totals.residuKeluar,
        ratio: residueRatio(totals.residuKeluar, totals.masuk),
      });
    }
    out.push({
      facilityId: f.id,
      name: f.name,
      kelurahan: f.kelurahan,
      months,
    });
  }
  return { facilities: out, generatedAt: new Date().toISOString() };
}

export type ScheduleRow = {
  facility: string;
  area: string;
  weekday: number;
  start: string;
  end: string;
  note: string | null;
};

export async function publicSchedule(): Promise<ScheduleRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("jadwal");
  const s = schema.serviceSchedule;
  return db
    .select({
      facility: schema.facility.name,
      area: schema.serviceArea.name,
      weekday: s.weekday,
      start: s.startTime,
      end: s.endTime,
      note: s.note,
    })
    .from(s)
    .innerJoin(schema.facility, eq(s.facilityId, schema.facility.id))
    .innerJoin(schema.serviceArea, eq(s.serviceAreaId, schema.serviceArea.id))
    .where(
      and(
        eq(s.active, true),
        eq(schema.facility.active, true),
        eq(schema.serviceArea.active, true),
      ),
    )
    .orderBy(
      asc(schema.facility.name),
      asc(schema.serviceArea.sort),
      asc(schema.serviceArea.name),
      asc(s.weekday),
      asc(s.startTime),
    );
}

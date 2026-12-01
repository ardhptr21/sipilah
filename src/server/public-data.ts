import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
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
  /** Newest first. */
  months: MonthlyResult[];
  /** All validated records since the first one (ISO date of the first). */
  impact: { masukDag: number; residuDag: number; since: string | null };
};

/** All-time validated intake and residue out for one facility. */
async function allTime(facilityId: string) {
  const ok = "tervalidasi" as const;
  const [[intake], [residue]] = await Promise.all([
    db
      .select({
        dag: sql<number>`coalesce(sum(${schema.intake.netDag}), 0)::int`,
        first: sql<string | null>`min(${schema.intake.occurredAt})::text`,
      })
      .from(schema.intake)
      .where(
        and(
          eq(schema.intake.facilityId, facilityId),
          eq(schema.intake.validationStatus, ok),
        ),
      ),
    db
      .select({
        dag: sql<number>`coalesce(sum(${schema.residueShipment.weightDag}), 0)::int`,
      })
      .from(schema.residueShipment)
      .where(
        and(
          eq(schema.residueShipment.facilityId, facilityId),
          eq(schema.residueShipment.validationStatus, ok),
        ),
      ),
  ]);
  return {
    masukDag: Number(intake?.dag ?? 0),
    residuDag: Number(residue?.dag ?? 0),
    since: intake?.first ?? null,
  };
}

const MONTHS = 6;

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
      impact: await allTime(f.id),
    });
  }
  return { facilities: out, generatedAt: new Date().toISOString() };
}

export type ScheduleRow = {
  facilityId: string;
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
      facilityId: schema.facility.id,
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

export type PublicFacility = {
  id: string;
  name: string;
  kelurahan: string | null;
};

/** Active facilities for the public TPS 3R pickers (/jadwal, /hasil). */
export async function publicFacilities(): Promise<PublicFacility[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("hasil");
  cacheTag("jadwal");
  return db
    .select({
      id: schema.facility.id,
      name: schema.facility.name,
      kelurahan: schema.facility.kelurahan,
    })
    .from(schema.facility)
    .where(eq(schema.facility.active, true))
    .orderBy(asc(schema.facility.name));
}

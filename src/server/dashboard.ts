import { and, desc, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { dayKeys, type Period } from "@/lib/period";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/sync/types";

// Dashboard data (PRD FK08). Totals use validated records only; data-quality
// figures (pending, devices) are shown next to them so gaps are visible.

export type Totals = {
  masuk: number;
  masukDitimbang: number;
  masukPerkiraan: number;
  produkKeluar: number;
  residuKeluar: number;
  susut: number;
};

export type CategoryRow = {
  id: string;
  name: string;
  colorToken: string;
  dag: number;
};

export type TrendPoint = {
  /** WIB Monday of the week, YYYY-MM-DD. */
  week: string;
  masuk: number;
  residuKeluar: number;
};

export type DeviceRow = {
  userName: string;
  lastSyncAt: Date | null;
  lastSeenAt: Date;
  reportedPending: number;
};

const sumInt = (col: Parameters<typeof sql>[1]) =>
  sql<number>`coalesce(sum(${col}), 0)::int`;

export async function periodTotals(
  db: Db,
  facilityId: string,
  period: Period,
): Promise<{ totals: Totals; categories: CategoryRow[] }> {
  const ok = "tervalidasi" as const;
  const i = schema.intake;
  const inPeriod = <
    T extends {
      facilityId: unknown;
      validationStatus: unknown;
      occurredAt: unknown;
    },
  >(
    t: T,
  ) =>
    and(
      eq(t.facilityId as typeof i.facilityId, facilityId),
      eq(t.validationStatus as typeof i.validationStatus, ok),
      gte(t.occurredAt as typeof i.occurredAt, period.from),
      lt(t.occurredAt as typeof i.occurredAt, period.to),
    );

  const [byMethod, categories, [dist], [res], [loss]] = await Promise.all([
    db
      .select({ method: i.method, dag: sumInt(i.netDag) })
      .from(i)
      .where(inPeriod(i))
      .groupBy(i.method),
    db
      .select({
        id: schema.wasteCategory.id,
        name: schema.wasteCategory.name,
        colorToken: schema.wasteCategory.colorToken,
        dag: sumInt(i.netDag),
      })
      .from(i)
      .innerJoin(
        schema.wasteCategory,
        eq(i.categoryId, schema.wasteCategory.id),
      )
      .where(inPeriod(i))
      .groupBy(
        schema.wasteCategory.id,
        schema.wasteCategory.name,
        schema.wasteCategory.colorToken,
      )
      .orderBy(desc(sumInt(i.netDag))),
    db
      .select({ dag: sumInt(schema.distribution.weightDag) })
      .from(schema.distribution)
      .where(inPeriod(schema.distribution)),
    db
      .select({ dag: sumInt(schema.residueShipment.weightDag) })
      .from(schema.residueShipment)
      .where(inPeriod(schema.residueShipment)),
    db
      .select({ dag: sumInt(schema.lossRecord.weightDag) })
      .from(schema.lossRecord)
      .where(inPeriod(schema.lossRecord)),
  ]);

  const m = (method: string) =>
    Number(byMethod.find((r) => r.method === method)?.dag ?? 0);
  return {
    totals: {
      masuk: m("ditimbang") + m("perkiraan"),
      masukDitimbang: m("ditimbang"),
      masukPerkiraan: m("perkiraan"),
      produkKeluar: Number(dist?.dag ?? 0),
      residuKeluar: Number(res?.dag ?? 0),
      susut: Number(loss?.dag ?? 0),
    },
    categories: categories.map((c) => ({ ...c, dag: Number(c.dag) })),
  };
}

/** Validated intake and residue out per WIB week, oldest first, gaps filled with 0. */
export async function weeklyTrend(
  db: Db,
  facilityId: string,
  weeks: { key: string; from: Date; to: Date }[],
): Promise<TrendPoint[]> {
  if (weeks.length === 0) return [];
  const from = weeks[0].from;
  const to = weeks[weeks.length - 1].to;
  // Monday (WIB) of each record: shift to WIB, truncate to ISO week.
  const weekOf = (col: AnyPgColumn) =>
    sql<string>`to_char(date_trunc('week', ${col} + interval '7 hours'), 'YYYY-MM-DD')`;

  const [intakes, residues] = await Promise.all([
    db
      .select({
        week: weekOf(schema.intake.occurredAt),
        dag: sumInt(schema.intake.netDag),
      })
      .from(schema.intake)
      .where(
        and(
          eq(schema.intake.facilityId, facilityId),
          eq(schema.intake.validationStatus, "tervalidasi"),
          gte(schema.intake.occurredAt, from),
          lt(schema.intake.occurredAt, to),
        ),
      )
      .groupBy(sql`1`),
    db
      .select({
        week: weekOf(schema.residueShipment.occurredAt),
        dag: sumInt(schema.residueShipment.weightDag),
      })
      .from(schema.residueShipment)
      .where(
        and(
          eq(schema.residueShipment.facilityId, facilityId),
          eq(schema.residueShipment.validationStatus, "tervalidasi"),
          gte(schema.residueShipment.occurredAt, from),
          lt(schema.residueShipment.occurredAt, to),
        ),
      )
      .groupBy(sql`1`),
  ]);

  const get = (rows: { week: string; dag: number }[], key: string) =>
    Number(rows.find((r) => r.week === key)?.dag ?? 0);
  return weeks.map((w) => ({
    week: w.key,
    masuk: get(intakes, w.key),
    residuKeluar: get(residues, w.key),
  }));
}

/** Pending validation count in the period (shown, never counted). */
export async function pendingInPeriod(
  db: Db,
  facilityId: string,
  period: Period,
) {
  const tables = [
    schema.intake,
    schema.distribution,
    schema.residueShipment,
    schema.lossRecord,
    schema.batch,
    schema.stockCount,
  ] as const;
  const counts = await Promise.all(
    tables.map(async (t) => {
      const [row] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(t)
        .where(
          and(
            eq(t.facilityId, facilityId),
            eq(t.validationStatus, "menunggu_validasi"),
            gte(t.occurredAt, period.from),
            lt(t.occurredAt, period.to),
          ),
        );
      return Number(row?.n ?? 0);
    }),
  );
  return counts.reduce((a, b) => a + b, 0);
}

/** Devices of the facility's recorders seen in the last 14 days: last sync and "known pending" (§12). */
export async function facilityDevices(
  db: Db,
  facilityId: string,
): Promise<DeviceRow[]> {
  const members = db
    .select({ userId: schema.membership.userId })
    .from(schema.membership)
    .where(eq(schema.membership.facilityId, facilityId));
  const rows = await db
    .select({
      userName: schema.user.name,
      lastSyncAt: schema.device.lastSyncAt,
      lastSeenAt: schema.device.lastSeenAt,
      reportedPending: schema.device.reportedPending,
    })
    .from(schema.device)
    .innerJoin(schema.user, eq(schema.device.userId, schema.user.id))
    .where(
      and(
        inArray(schema.device.userId, members),
        // Devices not seen for 14 days are retired phones / old browsers.
        gte(
          schema.device.lastSeenAt,
          new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
        ),
      ),
    )
    .orderBy(desc(schema.device.lastSeenAt))
    .limit(100);
  return rows;
}

/** Active closure dates (WIB, YYYY-MM-DD) of a facility within the period. */
export async function closureDates(
  db: Db,
  facilityId: string,
  period: Period,
): Promise<string[]> {
  const days = dayKeys(period);
  const rows = await db
    .select({ date: schema.facilityClosure.date })
    .from(schema.facilityClosure)
    .where(
      and(
        eq(schema.facilityClosure.facilityId, facilityId),
        eq(schema.facilityClosure.active, true),
        gte(schema.facilityClosure.date, days[0]),
        lte(schema.facilityClosure.date, days[days.length - 1]),
      ),
    );
  return rows.map((r) => r.date);
}

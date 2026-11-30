import {
  and,
  asc,
  eq,
  gt,
  gte,
  isNotNull,
  isNull,
  lt,
  lte,
  type SQL,
  sql,
} from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { selisih } from "@/lib/balance";
import type { Period } from "@/lib/period";
import type { RecordType } from "@/lib/records";
import { STOCK_BUCKETS, type StockBucket } from "@/lib/stock";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/sync/types";

// Mass balance (PRD §7.4, FK06). Validated records only; never guesses a missing
// stock count and never closes the gap with invented losses.
//
// The balance runs between the two physical counts that frame the period (the one
// at or just before its start, the one at or just after its end), so flows are
// taken over exactly that interval and the arithmetic closes when records are right.

const DAY = 24 * 60 * 60 * 1000;
/** How far from the period edges a stock count may be to frame it. */
const OPENING_BEFORE = 3 * DAY;
const OPENING_AFTER = 1 * DAY;
const CLOSING_BEFORE = 1 * DAY;
const CLOSING_AFTER = 3 * DAY;

export type StockSnapshot = {
  id: string;
  at: Date;
  totalDag: number;
  byBucket: Record<StockBucket, number>;
};

export type Flows = {
  masuk: number;
  masukDitimbang: number;
  masukPerkiraan: number;
  produkKeluar: number;
  residuKeluar: number;
  susut: number;
  susutBatch: number;
  susutLain: number;
  batchInput: number;
  batchProduk: number;
  batchResidu: number;
};

export type PendingSummary = { type: RecordType; count: number; dag: number };

export type BalanceResult = {
  opening: StockSnapshot | null;
  closing: StockSnapshot | null;
  /** Interval the flows were summed over (count to count, or the period). */
  window: { from: Date; to: Date; framedByCounts: boolean };
  flows: Flows;
  /** null = "Tidak dapat dihitung — stok fisik belum dicatat". */
  selisih: number | null;
  /** Book (expected) closing stock per bucket; null without an opening count. */
  book: Record<StockBucket, number> | null;
  pending: PendingSummary[];
};

const sumInt = (col: AnyPgColumn | SQL) =>
  sql<number>`coalesce(sum(${col}), 0)::int`;

async function stockCounts(db: Db, facilityId: string, from: Date, to: Date) {
  const counts = await db
    .select({ id: schema.stockCount.id, at: schema.stockCount.occurredAt })
    .from(schema.stockCount)
    .where(
      and(
        eq(schema.stockCount.facilityId, facilityId),
        eq(schema.stockCount.validationStatus, "tervalidasi"),
        gte(
          schema.stockCount.occurredAt,
          new Date(from.getTime() - OPENING_BEFORE),
        ),
        lte(
          schema.stockCount.occurredAt,
          new Date(to.getTime() + CLOSING_AFTER),
        ),
      ),
    )
    .orderBy(asc(schema.stockCount.occurredAt));
  return counts;
}

async function snapshot(db: Db, id: string, at: Date): Promise<StockSnapshot> {
  const rows = await db
    .select({
      bucket: schema.stockCountLine.bucket,
      dag: sumInt(schema.stockCountLine.weightDag),
    })
    .from(schema.stockCountLine)
    .where(eq(schema.stockCountLine.stockCountId, id))
    .groupBy(schema.stockCountLine.bucket);
  const byBucket = Object.fromEntries(
    STOCK_BUCKETS.map((b) => [b, 0]),
  ) as Record<StockBucket, number>;
  for (const r of rows) byBucket[r.bucket] = Number(r.dag);
  const totalDag = Object.values(byBucket).reduce((a, b) => a + b, 0);
  return { id, at, totalDag, byBucket };
}

export async function computeBalance(
  db: Db,
  facilityId: string,
  period: Period,
): Promise<BalanceResult> {
  const counts = await stockCounts(db, facilityId, period.from, period.to);
  const openingRow = counts
    .filter(
      (c) =>
        c.at.getTime() >= period.from.getTime() - OPENING_BEFORE &&
        c.at.getTime() <= period.from.getTime() + OPENING_AFTER,
    )
    .at(-1);
  const closingRow = counts
    .filter(
      (c) =>
        c.at.getTime() >= period.to.getTime() - CLOSING_BEFORE &&
        c.at.getTime() <= period.to.getTime() + CLOSING_AFTER &&
        (!openingRow || c.at > openingRow.at),
    )
    .at(-1);

  const [opening, closing] = await Promise.all([
    openingRow ? snapshot(db, openingRow.id, openingRow.at) : null,
    closingRow ? snapshot(db, closingRow.id, closingRow.at) : null,
  ]);

  const framed = Boolean(opening && closing);
  const window = framed
    ? {
        from: (opening as StockSnapshot).at,
        to: (closing as StockSnapshot).at,
        framedByCounts: true,
      }
    : { from: period.from, to: period.to, framedByCounts: false };
  // (count, count] when framed by counts; [from, to) for a plain period.
  const inWindow = (col: AnyPgColumn) =>
    framed
      ? and(gt(col, window.from), lte(col, window.to))
      : and(gte(col, window.from), lt(col, window.to));

  const flows = await sumFlows(db, facilityId, inWindow);
  const pending = await pendingIn(db, facilityId, inWindow);

  let book: Record<StockBucket, number> | null = null;
  if (opening) {
    const o = opening.byBucket;
    book = {
      bahan: o.bahan + flows.masuk - flows.batchInput,
      proses:
        o.proses +
        flows.batchInput -
        flows.batchProduk -
        flows.batchResidu -
        flows.susutBatch,
      produk: o.produk + flows.batchProduk - flows.produkKeluar,
      residu: o.residu + flows.batchResidu - flows.residuKeluar,
    };
  }

  return {
    opening,
    closing,
    window,
    flows,
    selisih:
      opening && closing
        ? selisih({
            stokAwal: opening.totalDag,
            masuk: flows.masuk,
            produkKeluar: flows.produkKeluar,
            residuKeluar: flows.residuKeluar,
            susut: flows.susut,
            stokAkhir: closing.totalDag,
          })
        : null,
    book,
    pending,
  };
}

type WindowFn = (col: AnyPgColumn) => SQL | undefined;

async function sumFlows(
  db: Db,
  facilityId: string,
  inWindow: WindowFn,
): Promise<Flows> {
  const ok = "tervalidasi" as const;
  const i = schema.intake;
  const d = schema.distribution;
  const r = schema.residueShipment;
  const l = schema.lossRecord;
  const b = schema.batch;

  const [
    intakeRows,
    [dist],
    [res],
    [lossBatch],
    [lossOther],
    [inputs],
    outputs,
  ] = await Promise.all([
    db
      .select({ method: i.method, dag: sumInt(i.netDag) })
      .from(i)
      .where(
        and(
          eq(i.facilityId, facilityId),
          eq(i.validationStatus, ok),
          inWindow(i.occurredAt),
        ),
      )
      .groupBy(i.method),
    db
      .select({ dag: sumInt(d.weightDag) })
      .from(d)
      .where(
        and(
          eq(d.facilityId, facilityId),
          eq(d.validationStatus, ok),
          inWindow(d.occurredAt),
        ),
      ),
    db
      .select({ dag: sumInt(r.weightDag) })
      .from(r)
      .where(
        and(
          eq(r.facilityId, facilityId),
          eq(r.validationStatus, ok),
          inWindow(r.occurredAt),
        ),
      ),
    db
      .select({ dag: sumInt(l.weightDag) })
      .from(l)
      .where(
        and(
          eq(l.facilityId, facilityId),
          eq(l.validationStatus, ok),
          isNotNull(l.batchId),
          inWindow(l.occurredAt),
        ),
      ),
    db
      .select({ dag: sumInt(l.weightDag) })
      .from(l)
      .where(
        and(
          eq(l.facilityId, facilityId),
          eq(l.validationStatus, ok),
          isNull(l.batchId),
          inWindow(l.occurredAt),
        ),
      ),
    // Internal movements: counted when the batch starts / finishes.
    db
      .select({ dag: sumInt(schema.batchInput.weightDag) })
      .from(schema.batchInput)
      .innerJoin(b, eq(schema.batchInput.batchId, b.id))
      .where(
        and(
          eq(b.facilityId, facilityId),
          eq(b.validationStatus, ok),
          inWindow(b.occurredAt),
        ),
      ),
    db
      .select({
        kind: schema.batchOutput.kind,
        dag: sumInt(schema.batchOutput.weightDag),
      })
      .from(schema.batchOutput)
      .innerJoin(b, eq(schema.batchOutput.batchId, b.id))
      .where(
        and(
          eq(b.facilityId, facilityId),
          eq(b.validationStatus, ok),
          eq(b.status, "selesai"),
          inWindow(b.endedAt),
        ),
      )
      .groupBy(schema.batchOutput.kind),
  ]);

  const by = (method: string) =>
    Number(intakeRows.find((x) => x.method === method)?.dag ?? 0);
  const susutBatch = Number(lossBatch?.dag ?? 0);
  const susutLain = Number(lossOther?.dag ?? 0);
  return {
    masuk: by("ditimbang") + by("perkiraan"),
    masukDitimbang: by("ditimbang"),
    masukPerkiraan: by("perkiraan"),
    produkKeluar: Number(dist?.dag ?? 0),
    residuKeluar: Number(res?.dag ?? 0),
    susut: susutBatch + susutLain,
    susutBatch,
    susutLain,
    batchInput: Number(inputs?.dag ?? 0),
    batchProduk: Number(outputs.find((o) => o.kind === "produk")?.dag ?? 0),
    batchResidu: Number(outputs.find((o) => o.kind === "residu")?.dag ?? 0),
  };
}

/** Records still awaiting validation in the window: listed, never counted. */
async function pendingIn(
  db: Db,
  facilityId: string,
  inWindow: WindowFn,
): Promise<PendingSummary[]> {
  const tables: [
    RecordType,
    (
      | typeof schema.intake
      | typeof schema.distribution
      | typeof schema.residueShipment
      | typeof schema.lossRecord
      | typeof schema.batch
      | typeof schema.stockCount
    ),
    AnyPgColumn | null,
  ][] = [
    ["intake", schema.intake, schema.intake.netDag],
    ["distribution", schema.distribution, schema.distribution.weightDag],
    [
      "residue_shipment",
      schema.residueShipment,
      schema.residueShipment.weightDag,
    ],
    ["loss", schema.lossRecord, schema.lossRecord.weightDag],
    ["batch", schema.batch, null],
    ["stock_count", schema.stockCount, null],
  ];
  const rows = await Promise.all(
    tables.map(async ([type, t, weight]) => {
      const [row] = await db
        .select({
          count: sql<number>`count(*)::int`,
          dag: weight ? sumInt(weight) : sql<number>`0`,
        })
        .from(t)
        .where(
          and(
            eq(t.facilityId, facilityId),
            eq(t.validationStatus, "menunggu_validasi"),
            inWindow(t.occurredAt),
          ),
        );
      return {
        type,
        count: Number(row?.count ?? 0),
        dag: Number(row?.dag ?? 0),
      };
    }),
  );
  return rows.filter((r) => r.count > 0);
}

import { and, desc, eq, gte, inArray, lte, type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  isClockSkewed,
  type RecordType,
  type ValidationStatus,
} from "@/lib/records";
import { formatKg } from "@/lib/weight";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/sync/types";

// One list shape for every record type, for the validation page and "Catatan
// saya". Summaries are short human text; `values` feed the correction form.

export type RecordRow = {
  type: RecordType;
  id: string;
  facilityId: string;
  occurredAt: Date;
  recordedById: string;
  recordedByName: string;
  summary: string;
  detail: string;
  weightDag: number | null;
  method: string | null;
  dupFlag: boolean;
  /** Device clock ahead of the server by more than 5 min (§7.2). */
  clockSkew: boolean;
  validationStatus: ValidationStatus;
  statusReason: string | null;
  version: number;
  values: Record<string, unknown>;
};

export type ListFilter = {
  facilityIds: string[];
  types: RecordType[];
  statuses?: ValidationStatus[];
  since?: Date;
  until?: Date;
  recordedBy?: string;
  ids?: string[];
  limit?: number;
};

/** The shared record columns, from any of the record tables. */
type Common = Record<
  "id" | "facilityId" | "occurredAt" | "recordedBy" | "validationStatus",
  AnyPgColumn
>;

function where(t: Common, f: ListFilter): SQL | undefined {
  return and(
    inArray(t.facilityId, f.facilityIds),
    f.statuses?.length ? inArray(t.validationStatus, f.statuses) : undefined,
    f.since ? gte(t.occurredAt, f.since) : undefined,
    f.until ? lte(t.occurredAt, f.until) : undefined,
    f.recordedBy ? eq(t.recordedBy, f.recordedBy) : undefined,
    f.ids ? inArray(t.id, f.ids) : undefined,
  );
}

const METHOD = { ditimbang: "ditimbang", perkiraan: "perkiraan" } as const;

export async function listRecords(db: Db, f: ListFilter): Promise<RecordRow[]> {
  if (f.facilityIds.length === 0 || f.types.length === 0) return [];
  const limit = f.limit ?? 200;
  const u = schema.user;
  const wants = (t: RecordType) => f.types.includes(t);
  const parts: Promise<RecordRow[]>[] = [];

  if (wants("intake")) {
    const t = schema.intake;
    parts.push(
      db
        .select({
          r: t,
          by: u.name,
          category: schema.wasteCategory.name,
          area: schema.serviceArea.name,
        })
        .from(t)
        .innerJoin(u, eq(t.recordedBy, u.id))
        .innerJoin(
          schema.wasteCategory,
          eq(t.categoryId, schema.wasteCategory.id),
        )
        .innerJoin(
          schema.serviceArea,
          eq(t.serviceAreaId, schema.serviceArea.id),
        )
        .where(where(t, f))
        .orderBy(desc(t.occurredAt))
        .limit(limit)
        .then((rows) =>
          rows.map(({ r, by, category, area }) => ({
            ...base("intake", r, by),
            summary: `${category} · ${formatKg(r.netDag)} kg`,
            detail: `${area} · kotor ${formatKg(r.grossDag)} − tara ${formatKg(r.tareDag)} · ${METHOD[r.method]}`,
            weightDag: r.netDag,
            method: r.method,
            values: {
              grossDag: r.grossDag,
              tareDag: r.tareDag,
              categoryId: r.categoryId,
              method: r.method,
              note: r.note,
            },
          })),
        ),
    );
  }

  if (wants("distribution")) {
    const t = schema.distribution;
    parts.push(
      db
        .select({
          r: t,
          by: u.name,
          product: schema.productType.name,
          partner: schema.partner.name,
        })
        .from(t)
        .innerJoin(u, eq(t.recordedBy, u.id))
        .innerJoin(
          schema.productType,
          eq(t.productTypeId, schema.productType.id),
        )
        .innerJoin(schema.partner, eq(t.partnerId, schema.partner.id))
        .where(where(t, f))
        .orderBy(desc(t.occurredAt))
        .limit(limit)
        .then((rows) =>
          rows.map(({ r, by, product, partner }) => ({
            ...base("distribution", r, by),
            summary: `${product} · ${formatKg(r.weightDag)} kg → ${partner}`,
            detail: `${METHOD[r.method]} · ${r.deliveryStatus.replaceAll("_", " ")} · bukti ${r.proofStatus.replaceAll("_", " ")}`,
            weightDag: r.weightDag,
            method: r.method,
            values: { weightDag: r.weightDag, method: r.method, note: r.note },
          })),
        ),
    );
  }

  if (wants("residue_shipment")) {
    const t = schema.residueShipment;
    parts.push(
      db
        .select({ r: t, by: u.name, partner: schema.partner.name })
        .from(t)
        .innerJoin(u, eq(t.recordedBy, u.id))
        .innerJoin(schema.partner, eq(t.partnerId, schema.partner.id))
        .where(where(t, f))
        .orderBy(desc(t.occurredAt))
        .limit(limit)
        .then((rows) =>
          rows.map(({ r, by, partner }) => ({
            ...base("residue_shipment", r, by),
            summary: `Residu ${formatKg(r.weightDag)} kg → ${partner}`,
            detail: `${METHOD[r.method]} · ${r.staffName}${r.vehicle ? ` · ${r.vehicle}` : ""} · bukti ${r.proofStatus.replaceAll("_", " ")}`,
            weightDag: r.weightDag,
            method: r.method,
            values: { weightDag: r.weightDag, method: r.method, note: r.note },
          })),
        ),
    );
  }

  if (wants("loss")) {
    const t = schema.lossRecord;
    parts.push(
      db
        .select({ r: t, by: u.name })
        .from(t)
        .innerJoin(u, eq(t.recordedBy, u.id))
        .where(where(t, f))
        .orderBy(desc(t.occurredAt))
        .limit(limit)
        .then((rows) =>
          rows.map(({ r, by }) => ({
            ...base("loss", r, by),
            summary: `Susut ${formatKg(r.weightDag)} kg`,
            detail: `${r.reason}${r.batchId ? " · dari batch" : ""} · ${METHOD[r.method]}`,
            weightDag: r.weightDag,
            method: r.method,
            values: {
              weightDag: r.weightDag,
              method: r.method,
              reason: r.reason,
            },
          })),
        ),
    );
  }

  if (wants("batch")) {
    const t = schema.batch;
    const inputDag = sql<number>`(select coalesce(sum(${schema.batchInput.weightDag}), 0)::int from ${schema.batchInput} where ${schema.batchInput.batchId} = ${t.id})`;
    const outputDag = sql<number>`(select coalesce(sum(${schema.batchOutput.weightDag}), 0)::int from ${schema.batchOutput} where ${schema.batchOutput.batchId} = ${t.id})`;
    parts.push(
      db
        .select({
          r: t,
          by: u.name,
          process: schema.processType.name,
          inputDag,
          outputDag,
        })
        .from(t)
        .innerJoin(u, eq(t.recordedBy, u.id))
        .innerJoin(
          schema.processType,
          eq(t.processTypeId, schema.processType.id),
        )
        .where(where(t, f))
        .orderBy(desc(t.occurredAt))
        .limit(limit)
        .then((rows) =>
          rows.map(({ r, by, process, inputDag, outputDag }) => ({
            ...base("batch", r, by),
            summary: `${process} · bahan ${formatKg(Number(inputDag))} kg`,
            detail:
              r.status === "berjalan"
                ? "Masih berjalan"
                : `${r.status} · hasil (produk + residu) ${formatKg(Number(outputDag))} kg`,
            weightDag: Number(inputDag),
            method: null,
            values: {},
          })),
        ),
    );
  }

  if (wants("stock_count")) {
    const t = schema.stockCount;
    const totalDag = sql<number>`(select coalesce(sum(${schema.stockCountLine.weightDag}), 0)::int from ${schema.stockCountLine} where ${schema.stockCountLine.stockCountId} = ${t.id})`;
    const lines = sql<number>`(select count(*)::int from ${schema.stockCountLine} where ${schema.stockCountLine.stockCountId} = ${t.id})`;
    parts.push(
      db
        .select({ r: t, by: u.name, totalDag, lines })
        .from(t)
        .innerJoin(u, eq(t.recordedBy, u.id))
        .where(where(t, f))
        .orderBy(desc(t.occurredAt))
        .limit(limit)
        .then((rows) =>
          rows.map(({ r, by, totalDag, lines }) => ({
            ...base("stock_count", r, by),
            summary: `Stok opname · ${formatKg(Number(totalDag))} kg`,
            detail: `${Number(lines)} baris${r.note ? ` · ${r.note}` : ""}`,
            weightDag: Number(totalDag),
            method: null,
            values: {},
          })),
        ),
    );
  }

  return (await Promise.all(parts))
    .flat()
    .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
    .slice(0, limit);
}

function base(
  type: RecordType,
  r: {
    id: string;
    facilityId: string;
    occurredAt: Date;
    receivedAt: Date;
    recordedBy: string;
    dupFlag: boolean;
    validationStatus: ValidationStatus;
    statusReason: string | null;
    version: number;
  },
  by: string,
) {
  return {
    type,
    id: r.id,
    facilityId: r.facilityId,
    occurredAt: r.occurredAt,
    recordedById: r.recordedBy,
    recordedByName: by,
    dupFlag: r.dupFlag,
    clockSkew: isClockSkewed(r.occurredAt, r.receivedAt),
    validationStatus: r.validationStatus,
    statusReason: r.statusReason,
    version: r.version,
  };
}

/** Pending counts per type, for the validation page tabs. */
export async function pendingCounts(db: Db, facilityIds: string[]) {
  const counts = {} as Record<RecordType, number>;
  if (facilityIds.length === 0) return counts;
  const tables = {
    intake: schema.intake,
    batch: schema.batch,
    distribution: schema.distribution,
    residue_shipment: schema.residueShipment,
    loss: schema.lossRecord,
    stock_count: schema.stockCount,
  } as const;
  await Promise.all(
    (Object.keys(tables) as RecordType[]).map(async (type) => {
      const t = tables[type];
      const [row] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(t)
        .where(
          and(
            inArray(t.facilityId, facilityIds),
            eq(t.validationStatus, "menunggu_validasi"),
          ),
        );
      counts[type] = Number(row?.n ?? 0);
    }),
  );
  return counts;
}

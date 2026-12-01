import { beforeAll, describe, expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { v7 as uuidv7 } from "uuid";
import { parsePeriod } from "@/lib/period";
import { RECORD_LABEL, type RecordType } from "@/lib/records";
import type { SyncEntity, SyncOp } from "@/lib/sync-protocol";
import { periodTotals } from "@/server/dashboard";
import * as schema from "@/server/db/schema";
import type { Actor } from "@/server/records/tables";
import { changeValidation } from "@/server/records/validation";
import { processPush } from "@/server/sync/push";
import { buildPeriodCsv, CSV_HEADER } from "./csv";

// Gate M03 (PRD FK08): the CSV's totals equal the dashboard's, for the same
// facility and period. Mixes statuses, methods, a batch loss, records exactly on
// the period edges and records just outside them.

const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
const deviceId = uuidv7();
const week = parsePeriod("minggu", "2026-11-02"); // Mon 2 – Sun 8 Nov WIB

let facilityId: string;
let otherFacilityId: string;
let areaId: string;
let otherAreaId: string;
let organikId: string;
let komposId: string;
let processId: string;
let tpaId: string;
let pengepulId: string;
let petugas: Actor;
let pj: Actor;

const at = (ms: number) => new Date(ms).toISOString();
const inside = (hours: number) => at(week.from.getTime() + hours * 3_600_000);

const created: { type: RecordType; id: string }[] = [];

async function push(
  entity: SyncEntity,
  occurredAt: string,
  payload: Record<string, unknown>,
  type: RecordType,
  facility = facilityId,
) {
  const id = (payload.id as string | undefined) ?? uuidv7();
  const op: SyncOp = {
    opId: uuidv7(),
    entity,
    kind: "create",
    createdAt: new Date().toISOString(),
    payload: { id, facilityId: facility, occurredAt, ...payload },
  };
  const user: Actor =
    facility === facilityId
      ? petugas
      : {
          id: "u-p",
          isAdmin: false,
          memberships: [{ facilityId: facility, role: "petugas" }],
        };
  const [r] = await processPush({
    db,
    user,
    request: { deviceId, pending: 1, ops: [op] },
  });
  expect(r.status).toBe("accepted");
  created.push({ type, id });
  return id;
}

const intake = (
  occurredAt: string,
  grossDag: number,
  method: "ditimbang" | "perkiraan" = "ditimbang",
  facility = facilityId,
) =>
  push(
    "intake",
    occurredAt,
    {
      serviceAreaId: facility === facilityId ? areaId : otherAreaId,
      categoryId: organikId,
      containerId: null,
      grossDag,
      tareDag: method === "ditimbang" ? 50 : 0,
      method,
      note: null,
    },
    "intake",
    facility,
  );

const validate = (type: RecordType, ids: string[]) =>
  changeValidation({ db, actor: pj, type, ids, action: "validasi" });

/** "1.234,56" → 123456 dag. */
function kgToDag(text: string) {
  if (!text) return 0;
  const [whole, frac = ""] = text.replaceAll(".", "").split(",");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

function parseCsv(csv: string) {
  expect(csv.startsWith("﻿")).toBe(true);
  const [head, ...lines] = csv.slice(1).trimEnd().split("\r\n");
  expect(head.split(";")).toEqual([...CSV_HEADER]);
  // Test data has no `;` or quotes inside fields.
  return lines.map((l) => {
    const cells = l.split(";");
    return Object.fromEntries(CSV_HEADER.map((h, i) => [h, cells[i]]));
  });
}

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [f, g] = await db
    .insert(schema.facility)
    .values([
      { code: "F", name: "F" },
      { code: "G", name: "G" },
    ])
    .returning();
  facilityId = f.id;
  otherFacilityId = g.id;
  const areas = await db
    .insert(schema.serviceArea)
    .values([
      { facilityId, name: "RW 01" },
      { facilityId: otherFacilityId, name: "RW 09" },
    ])
    .returning();
  areaId = areas[0].id;
  otherAreaId = areas[1].id;
  const [cat] = await db
    .insert(schema.wasteCategory)
    .values({
      code: "ORG",
      name: "Organik",
      group: "organik",
      colorToken: "cat-organik",
    })
    .returning();
  organikId = cat.id;
  const [kompos] = await db
    .insert(schema.productType)
    .values({ name: "Kompos" })
    .returning();
  komposId = kompos.id;
  const [proc] = await db
    .insert(schema.processType)
    .values({ name: "Pengomposan" })
    .returning();
  processId = proc.id;
  const partners = await db
    .insert(schema.partner)
    .values([
      { facilityId, name: "TPA", type: "tpa" },
      { facilityId, name: "Pengepul", type: "pengepul" },
    ])
    .returning();
  tpaId = partners[0].id;
  pengepulId = partners[1].id;
  await db.insert(schema.user).values([
    { id: "u-p", name: "Petugas", email: "p@x.local", username: "p" },
    { id: "u-pj", name: "PJ", email: "pj@x.local", username: "pj" },
  ]);
  petugas = {
    id: "u-p",
    isAdmin: false,
    memberships: [
      { facilityId, role: "petugas" },
      { facilityId: otherFacilityId, role: "petugas" },
    ],
  };
  pj = {
    id: "u-pj",
    isAdmin: false,
    memberships: [
      { facilityId, role: "penanggung_jawab" },
      { facilityId: otherFacilityId, role: "penanggung_jawab" },
    ],
  };

  // Intake: on both edges, inside, both methods, odd weights (rounding).
  const first = await intake(at(week.from.getTime()), 1234);
  const last = await intake(at(week.to.getTime() - 1), 999, "perkiraan");
  const mid = await intake(inside(30), 123_457);
  const est = await intake(inside(50), 777, "perkiraan");
  const pendingIntake = await intake(inside(60), 5000);
  const rejected = await intake(inside(61), 4000);
  // Just outside the week, and another facility: never counted.
  const before = await intake(at(week.from.getTime() - 1), 10_000);
  const after = await intake(at(week.to.getTime()), 10_000);
  const elsewhere = await intake(
    inside(10),
    10_000,
    "ditimbang",
    otherFacilityId,
  );

  const dist = await push(
    "distribution",
    inside(70),
    {
      productTypeId: komposId,
      partnerId: pengepulId,
      weightDag: 12_345,
      method: "ditimbang",
      note: null,
    },
    "distribution",
  );
  const res = await push(
    "residue_shipment",
    inside(80),
    {
      partnerId: tpaId,
      weightDag: 30_001,
      method: "perkiraan",
      staffName: "Sopir",
      vehicle: null,
      note: null,
    },
    "residue_shipment",
  );
  const loss = await push(
    "loss",
    inside(90),
    { weightDag: 333, method: "perkiraan", reason: "tumpah" },
    "loss",
  );
  // A batch whose finish writes a batch loss.
  const batchId = await push(
    "batch_start",
    inside(5),
    {
      processTypeId: processId,
      inputs: [
        { categoryId: organikId, weightDag: 20_000, method: "ditimbang" },
      ],
      note: null,
    },
    "batch",
  );
  const batchLoss = uuidv7();
  await push(
    "batch_finish",
    inside(100),
    {
      id: batchId,
      products: [
        { productTypeId: komposId, weightDag: 8_000, method: "ditimbang" },
      ],
      residue: null,
      loss: {
        id: batchLoss,
        weightDag: 12_000,
        method: "perkiraan",
        reason: "susut air",
      },
      note: null,
    },
    "batch",
  );

  await validate("intake", [first, last, mid, est, before, after, elsewhere]);
  await changeValidation({
    db,
    actor: pj,
    type: "intake",
    ids: [rejected],
    action: "tolak",
    reason: "foto tidak sesuai",
  });
  await validate("distribution", [dist]);
  await validate("residue_shipment", [res]);
  await validate("loss", [loss, batchLoss]);
  await validate("batch", [batchId]);
  void pendingIntake; // stays menunggu_validasi
});

describe("CSV = dashboard (M03)", () => {
  test("validated CSV totals equal periodTotals, per flow and per method", async () => {
    const { totals } = await periodTotals(db, facilityId, week);
    const { csv, truncated } = await buildPeriodCsv(db, {
      facilityId,
      period: week,
      all: false,
    });
    expect(truncated).toBe(false);
    const rows = parseCsv(csv);
    const sum = (type: RecordType, method?: string) =>
      rows
        .filter(
          (r) =>
            r.jenis === RECORD_LABEL[type] && (!method || r.metode === method),
        )
        .reduce((s, r) => s + kgToDag(r.berat_kg), 0);

    expect(sum("intake")).toBe(totals.masuk);
    expect(sum("intake", "ditimbang")).toBe(totals.masukDitimbang);
    expect(sum("intake", "perkiraan")).toBe(totals.masukPerkiraan);
    expect(sum("distribution")).toBe(totals.produkKeluar);
    expect(sum("residue_shipment")).toBe(totals.residuKeluar);
    expect(sum("loss")).toBe(totals.susut);

    // Sanity: the expected numbers, so a bug in both can't hide.
    expect(totals.masuk).toBe(1234 - 50 + 999 + 123_457 - 50 + 777);
    expect(totals.produkKeluar).toBe(12_345);
    expect(totals.residuKeluar).toBe(30_001);
    expect(totals.susut).toBe(333 + 12_000);
    expect(rows.every((r) => r.status_validasi === "Tervalidasi")).toBe(true);
  });

  test("status=semua also lists pending and rejected rows, flagged by status", async () => {
    const { csv } = await buildPeriodCsv(db, {
      facilityId,
      period: week,
      all: true,
    });
    const rows = parseCsv(csv);
    const statuses = new Set(rows.map((r) => r.status_validasi));
    expect(statuses.has("Menunggu validasi")).toBe(true);
    expect(statuses.has("Ditolak")).toBe(true);
    expect(rows.filter((r) => r.jenis === RECORD_LABEL.intake)).toHaveLength(6);
  });

  test("records outside the period or facility never appear", async () => {
    const { csv } = await buildPeriodCsv(db, {
      facilityId,
      period: week,
      all: true,
    });
    const ids = new Set(parseCsv(csv).map((r) => r.id));
    const outside = created.slice(6, 9).map((c) => c.id);
    for (const id of outside) expect(ids.has(id)).toBe(false);
  });
});

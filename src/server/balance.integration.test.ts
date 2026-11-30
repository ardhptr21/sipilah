import { beforeAll, describe, expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { v7 as uuidv7 } from "uuid";
import { periodOf } from "@/lib/period";
import { computeBalance } from "./balance";
import * as schema from "./db/schema";

// PRD §9.2 / FK03 acceptance: a composting batch started in week 1 and finished
// in week 2 gives a closed balance in both weeks. Plus the "no count" rule.

const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
let facilityId: string;
let organikId: string;
let komposId: string;
let processId: string;
let tpaId: string;
let areaId: string;

// Week 1 = Mon 30 Nov – Sun 6 Dec 2026 (WIB); week 2 = 7–13 Dec; week 3 starts 14 Dec.
const wib = (date: string, time = "08:00") =>
  new Date(`${date}T${time}:00+07:00`);
const week1 = periodOf("minggu", wib("2026-12-02"));
const week2 = periodOf("minggu", wib("2026-12-09"));
const week4 = periodOf("minggu", wib("2026-12-23"));

const common = () => ({
  facilityId,
  recordedBy: "u",
  sourceOpId: uuidv7(),
  validationStatus: "tervalidasi" as const,
});

async function stockCount(
  at: Date,
  lines: Partial<Record<"bahan" | "proses" | "produk" | "residu", number>>,
  batchId?: string,
  status: "tervalidasi" | "menunggu_validasi" = "tervalidasi",
) {
  const id = uuidv7();
  await db
    .insert(schema.stockCount)
    .values({ ...common(), id, occurredAt: at, validationStatus: status });
  const rows = Object.entries(lines).map(([bucket, dag]) => ({
    stockCountId: id,
    bucket: bucket as "bahan",
    categoryId: bucket === "bahan" ? organikId : null,
    productTypeId: bucket === "produk" ? komposId : null,
    batchId: bucket === "proses" ? (batchId ?? null) : null,
    weightDag: dag as number,
    method: "perkiraan" as const,
  }));
  if (rows.length) await db.insert(schema.stockCountLine).values(rows);
}

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [f] = await db
    .insert(schema.facility)
    .values({ code: "F", name: "F" })
    .returning();
  facilityId = f.id;
  await db
    .insert(schema.user)
    .values({ id: "u", name: "U", email: "u@x.local", username: "u" });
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
  const [area] = await db
    .insert(schema.serviceArea)
    .values({ facilityId, name: "RW 01" })
    .returning();
  areaId = area.id;
  const [tpa] = await db
    .insert(schema.partner)
    .values({ facilityId, name: "TPA", type: "tpa" })
    .returning();
  tpaId = tpa.id;

  // Week 1: count 0 on Monday, receive 300 kg on Tuesday, start the batch on Friday.
  await stockCount(wib("2026-11-30", "07:00"), {});
  await db.insert(schema.intake).values({
    ...common(),
    id: uuidv7(),
    occurredAt: wib("2026-12-01"),
    serviceAreaId: areaId,
    categoryId: organikId,
    grossDag: 30_000,
    tareDag: 0,
    method: "ditimbang",
  });
  // A pending intake: listed, never counted.
  await db.insert(schema.intake).values({
    ...common(),
    validationStatus: "menunggu_validasi",
    id: uuidv7(),
    occurredAt: wib("2026-12-02"),
    serviceAreaId: areaId,
    categoryId: organikId,
    grossDag: 999,
    tareDag: 0,
    method: "perkiraan",
  });
  const batchId = uuidv7();
  await db.insert(schema.batch).values({
    ...common(),
    id: batchId,
    occurredAt: wib("2026-12-04"),
    processTypeId: processId,
    status: "selesai",
    endedAt: wib("2026-12-09"),
  });
  await db.insert(schema.batchInput).values({
    batchId,
    categoryId: organikId,
    weightDag: 30_000,
    method: "ditimbang",
  });
  // Monday of week 2: the WIP is counted in `proses`.
  await stockCount(wib("2026-12-07", "07:00"), { proses: 30_000 }, batchId);
  // Wednesday week 2: finish — kompos 120, residu 20, moisture loss 160.
  await db.insert(schema.batchOutput).values([
    {
      batchId,
      kind: "produk",
      productTypeId: komposId,
      weightDag: 12_000,
      method: "ditimbang",
    },
    {
      batchId,
      kind: "residu",
      productTypeId: null,
      weightDag: 2_000,
      method: "perkiraan",
    },
  ]);
  await db.insert(schema.lossRecord).values({
    ...common(),
    id: uuidv7(),
    occurredAt: wib("2026-12-09"),
    weightDag: 16_000,
    method: "perkiraan",
    reason: "susut kadar air",
    batchId,
  });
  // Friday week 2: residue to TPA (validated) — leaves stock once.
  await db.insert(schema.residueShipment).values({
    ...common(),
    id: uuidv7(),
    occurredAt: wib("2026-12-11"),
    weightDag: 2_000,
    method: "perkiraan",
    partnerId: tpaId,
    staffName: "Sopir",
    deliveryStatus: "diterima",
  });
  // Monday of week 3: only compost left.
  await stockCount(wib("2026-12-14", "07:00"), { produk: 12_000 });
  // An unvalidated count is never used.
  await stockCount(
    wib("2026-12-21", "07:00"),
    { produk: 1 },
    undefined,
    "menunggu_validasi",
  );
});

describe("mass balance across a week boundary (PRD §9.2)", () => {
  test("week 1 closes: 0 + 300 − 300 in process = 0", async () => {
    const b = await computeBalance(db, facilityId, week1);
    expect(b.flows.masuk).toBe(30_000);
    expect(b.opening?.totalDag).toBe(0);
    expect(b.closing?.totalDag).toBe(30_000);
    expect(b.selisih).toBe(0);
    expect(b.book).toEqual({ bahan: 0, proses: 30_000, produk: 0, residu: 0 });
    expect(b.pending).toEqual([{ type: "intake", count: 1, dag: 999 }]);
  });

  test("week 2 closes: 300 − residue 20 − loss 160 = 120 compost", async () => {
    const b = await computeBalance(db, facilityId, week2);
    expect(b.flows.masuk).toBe(0);
    expect(b.flows.residuKeluar).toBe(2_000);
    expect(b.flows.susut).toBe(16_000);
    expect(b.flows.batchProduk).toBe(12_000);
    // Internal transfers never count as output.
    expect(b.flows.produkKeluar).toBe(0);
    expect(b.selisih).toBe(0);
    expect(b.book).toEqual({ bahan: 0, proses: 0, produk: 12_000, residu: 0 });
  });

  test("no validated count → cannot be computed, never guessed", async () => {
    const b = await computeBalance(db, facilityId, week4);
    expect(b.selisih).toBeNull();
    expect(b.closing).toBeNull();
  });
});

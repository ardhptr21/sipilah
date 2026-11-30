import { beforeAll, describe, expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { v7 as uuidv7 } from "uuid";
import type { SyncEntity, SyncOp } from "@/lib/sync-protocol";
import * as schema from "@/server/db/schema";
import { buildPull } from "./pull";
import { processPush, type SyncUser } from "./push";

// Material flow after intake (PRD FK03, FK04, §7.3 stock count + loss), M01.

const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
const deviceId = uuidv7();

let facilityId: string;
let otherFacilityId: string;
let organikId: string;
let komposId: string;
let processId: string;
let pengepulId: string;
let tpaId: string;
let petugas: SyncUser;
let otherPetugas: SyncUser;

const now = () => new Date().toISOString();

function op(entity: SyncEntity, payload: Record<string, unknown>): SyncOp {
  return {
    opId: uuidv7(),
    entity,
    kind: "create",
    createdAt: now(),
    payload: { id: uuidv7(), facilityId, occurredAt: now(), ...payload },
  };
}

const distributionOp = (over: Record<string, unknown> = {}) =>
  op("distribution", {
    productTypeId: komposId,
    partnerId: pengepulId,
    weightDag: 12_000,
    method: "ditimbang",
    note: null,
    ...over,
  });

const startOp = (over: Record<string, unknown> = {}) =>
  op("batch_start", {
    processTypeId: processId,
    inputs: [{ categoryId: organikId, weightDag: 30_000, method: "ditimbang" }],
    note: null,
    ...over,
  });

const finishOp = (batchId: string, over: Record<string, unknown> = {}) =>
  op("batch_finish", {
    id: batchId,
    products: [
      { productTypeId: komposId, weightDag: 12_000, method: "ditimbang" },
    ],
    residue: { weightDag: 2_000, method: "perkiraan" },
    loss: {
      id: uuidv7(),
      weightDag: 16_000,
      method: "perkiraan",
      reason: "susut kadar air",
    },
    note: null,
    ...over,
  });

const push = (user: SyncUser, ops: SyncOp[]) =>
  processPush({ db, user, request: { deviceId, pending: ops.length, ops } });

const idOf = (o: SyncOp) => (o.payload as { id: string }).id;

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [f1, f2] = await db
    .insert(schema.facility)
    .values([
      { code: "F1", name: "TPS 3R Satu" },
      { code: "F2", name: "TPS 3R Dua" },
    ])
    .returning();
  facilityId = f1.id;
  otherFacilityId = f2.id;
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
  const [pengepul, tpa] = await db
    .insert(schema.partner)
    .values([
      { facilityId, name: "Pengepul", type: "pengepul" },
      { facilityId, name: "TPA", type: "tpa" },
    ])
    .returning();
  pengepulId = pengepul.id;
  tpaId = tpa.id;
  await db.insert(schema.user).values([
    { id: "u-p", name: "Petugas", email: "p@x.local", username: "p" },
    { id: "u-o", name: "Lain", email: "o@x.local", username: "o" },
  ]);
  petugas = { id: "u-p", memberships: [{ facilityId, role: "petugas" }] };
  otherPetugas = {
    id: "u-o",
    memberships: [{ facilityId: otherFacilityId, role: "petugas" }],
  };
});

describe("distribution (FK04)", () => {
  test("accepted with delivery + proof pending; replay is idempotent", async () => {
    const o = distributionOp();
    const [first] = await push(petugas, [o]);
    const [again] = await push(petugas, [o]);
    expect(first.status).toBe("accepted");
    expect(again).toEqual(first);
    const rows = await db
      .select()
      .from(schema.distribution)
      .where(eq(schema.distribution.id, idOf(o)));
    expect(rows).toHaveLength(1);
    expect(rows[0].deliveryStatus).toBe("menunggu_konfirmasi");
    expect(rows[0].proofStatus).toBe("belum_lengkap");
  });

  test("rejects a TPA as product recipient", async () => {
    const [r] = await push(petugas, [distributionOp({ partnerId: tpaId })]);
    expect(r.status).toBe("rejected");
    expect(r.errors?.join(" ")).toContain("pengepul");
  });

  test("rejects an unknown product type", async () => {
    const [r] = await push(petugas, [
      distributionOp({ productTypeId: uuidv7() }),
    ]);
    expect(r.status).toBe("rejected");
  });
});

describe("batch (FK03)", () => {
  test("start → open in pull → finish → closed, with outputs and loss", async () => {
    const start = startOp();
    const batchId = idOf(start);
    expect((await push(petugas, [start]))[0].status).toBe("accepted");

    const open = (await buildPull(db, petugas)).master.openBatches;
    expect(open.find((b) => b.id === batchId)?.inputDag).toBe(30_000);

    const finish = finishOp(batchId);
    const [done] = await push(petugas, [finish]);
    expect(done.status).toBe("accepted");
    expect(done.record?.id).toBe(batchId);

    const [row] = await db
      .select()
      .from(schema.batch)
      .where(eq(schema.batch.id, batchId));
    expect(row.status).toBe("selesai");
    expect(row.endedAt).not.toBeNull();
    const outputs = await db
      .select()
      .from(schema.batchOutput)
      .where(eq(schema.batchOutput.batchId, batchId));
    expect(outputs.map((o) => o.kind).sort()).toEqual(["produk", "residu"]);
    const losses = await db
      .select()
      .from(schema.lossRecord)
      .where(eq(schema.lossRecord.batchId, batchId));
    expect(losses[0].reason).toBe("susut kadar air");

    const after = (await buildPull(db, petugas)).master.openBatches;
    expect(after.some((b) => b.id === batchId)).toBe(false);

    // Replaying the finish returns the same result, no second set of outputs.
    expect((await push(petugas, [finish]))[0]).toEqual(done);
    const outputsAfter = await db
      .select()
      .from(schema.batchOutput)
      .where(eq(schema.batchOutput.batchId, batchId));
    expect(outputsAfter).toHaveLength(2);
  });

  test("start and finish queued offline sync in one push, in order", async () => {
    const start = startOp();
    const finish = finishOp(idOf(start), { residue: null, loss: null });
    const results = await push(petugas, [start, finish]);
    expect(results.map((r) => r.status)).toEqual(["accepted", "accepted"]);
  });

  test("a second finish (other device) is rejected", async () => {
    const start = startOp();
    await push(petugas, [start]);
    await push(petugas, [finishOp(idOf(start))]);
    const [second] = await push(petugas, [finishOp(idOf(start))]);
    expect(second.status).toBe("rejected");
    expect(second.errors?.join(" ")).toContain("sudah selesai");
  });

  test("finish needs at least one result and a loss reason", async () => {
    const start = startOp();
    await push(petugas, [start]);
    const [empty] = await push(petugas, [
      finishOp(idOf(start), { products: [], residue: null, loss: null }),
    ]);
    expect(empty.status).toBe("rejected");
    const [noReason] = await push(petugas, [
      finishOp(idOf(start), {
        loss: { id: uuidv7(), weightDag: 100, method: "perkiraan", reason: "" },
      }),
    ]);
    expect(noReason.status).toBe("rejected");
  });

  test("cannot finish another facility's batch", async () => {
    const start = startOp();
    await push(petugas, [start]);
    const [r] = await push(otherPetugas, [
      finishOp(idOf(start), { facilityId: otherFacilityId }),
    ]);
    expect(r.status).toBe("rejected");
  });

  test("finish before the start time is rejected", async () => {
    const start = startOp();
    await push(petugas, [start]);
    const [r] = await push(petugas, [
      finishOp(idOf(start), { occurredAt: "2020-01-01T00:00:00.000Z" }),
    ]);
    expect(r.status).toBe("rejected");
  });
});

describe("loss + stock count", () => {
  test("standalone loss needs a reason", async () => {
    const ok = op("loss", {
      weightDag: 500,
      method: "perkiraan",
      reason: "tumpah saat dipindah",
    });
    const bad = op("loss", {
      weightDag: 500,
      method: "perkiraan",
      reason: " ",
    });
    const [a, b] = await push(petugas, [ok, bad]);
    expect(a.status).toBe("accepted");
    expect(b.status).toBe("rejected");
  });

  test("stock count stores lines for every bucket", async () => {
    const start = startOp();
    await push(petugas, [start]);
    const count = op("stock_count", {
      note: null,
      lines: [
        {
          bucket: "bahan",
          categoryId: organikId,
          productTypeId: null,
          batchId: null,
          weightDag: 4_000,
          method: "perkiraan",
        },
        {
          bucket: "proses",
          categoryId: null,
          productTypeId: null,
          batchId: idOf(start),
          weightDag: 25_000,
          method: "perkiraan",
        },
        {
          bucket: "produk",
          categoryId: null,
          productTypeId: komposId,
          batchId: null,
          weightDag: 3_000,
          method: "ditimbang",
        },
        {
          bucket: "residu",
          categoryId: null,
          productTypeId: null,
          batchId: null,
          weightDag: 0,
          method: "perkiraan",
        },
      ],
    });
    const [r] = await push(petugas, [count]);
    expect(r.status).toBe("accepted");
    const lines = await db
      .select()
      .from(schema.stockCountLine)
      .where(eq(schema.stockCountLine.stockCountId, idOf(count)));
    expect(lines).toHaveLength(4);
  });

  test("rejects a line whose bucket and reference disagree", async () => {
    const [r] = await push(petugas, [
      op("stock_count", {
        note: null,
        lines: [
          {
            bucket: "produk",
            categoryId: organikId,
            productTypeId: null,
            batchId: null,
            weightDag: 100,
            method: "perkiraan",
          },
        ],
      }),
    ]);
    expect(r.status).toBe("rejected");
  });

  test("pull reports status for every record type the user made", async () => {
    const { records } = await buildPull(db, petugas);
    expect(new Set(records.map((r) => r.entity))).toEqual(
      new Set(["distribution", "batch_start", "loss", "stock_count"]),
    );
  });
});

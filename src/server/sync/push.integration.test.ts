import { beforeAll, describe, expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { v7 as uuidv7 } from "uuid";
import type { SyncOp } from "@/lib/sync-protocol";
import * as schema from "@/server/db/schema";
import { buildPull } from "./pull";
import { canonicalJson, processPush, type SyncUser } from "./push";

// Sync push/pull against an in-process Postgres with the real migrations (PRD §12.3, M05).

const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
const deviceId = uuidv7();

let facilityId: string;
let otherFacilityId: string;
let areaId: string;
let otherAreaId: string;
let categoryId: string;
let tpaId: string;
let pengepulId: string;
let otherTpaId: string;
let petugas: SyncUser;
let dlh: SyncUser;

function intakeOp(overrides: Record<string, unknown> = {}): SyncOp {
  return {
    opId: uuidv7(),
    entity: "intake",
    kind: "create",
    createdAt: new Date().toISOString(),
    payload: {
      id: uuidv7(),
      facilityId,
      occurredAt: new Date().toISOString(),
      serviceAreaId: areaId,
      categoryId,
      containerId: null,
      grossDag: 5040,
      tareDag: 40,
      method: "ditimbang",
      note: null,
      ...overrides,
    },
  };
}

function residueOp(overrides: Record<string, unknown> = {}): SyncOp {
  return {
    opId: uuidv7(),
    entity: "residue_shipment",
    kind: "create",
    createdAt: new Date().toISOString(),
    payload: {
      id: uuidv7(),
      facilityId,
      occurredAt: new Date().toISOString(),
      partnerId: tpaId,
      weightDag: 30_000,
      method: "perkiraan",
      staffName: "Pak Sopir",
      vehicle: "H 1234 AB",
      note: null,
      ...overrides,
    },
  };
}

const push = (user: SyncUser, ops: SyncOp[]) =>
  processPush({ db, user, request: { deviceId, pending: ops.length, ops } });

const countIntakes = async () => (await db.select().from(schema.intake)).length;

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
  const [a1, a2] = await db
    .insert(schema.serviceArea)
    .values([
      { facilityId, name: "RW 01" },
      { facilityId: otherFacilityId, name: "RW 09" },
    ])
    .returning();
  areaId = a1.id;
  otherAreaId = a2.id;
  const [cat] = await db
    .insert(schema.wasteCategory)
    .values({
      code: "ORG",
      name: "Organik",
      group: "organik",
      colorToken: "cat-organik",
    })
    .returning();
  categoryId = cat.id;
  const [tpa, pengepul, otherTpa] = await db
    .insert(schema.partner)
    .values([
      { facilityId, name: "TPA Jatibarang", type: "tpa" },
      { facilityId, name: "Pengepul", type: "pengepul" },
      { facilityId: otherFacilityId, name: "TPA Lain", type: "tpa" },
    ])
    .returning();
  tpaId = tpa.id;
  pengepulId = pengepul.id;
  otherTpaId = otherTpa.id;
  await db.insert(schema.user).values([
    { id: "u-petugas", name: "Petugas", email: "p@x.local", username: "p" },
    { id: "u-dlh", name: "DLH", email: "d@x.local", username: "d" },
  ]);
  petugas = {
    id: "u-petugas",
    memberships: [{ facilityId, role: "petugas" }],
  };
  dlh = { id: "u-dlh", memberships: [{ facilityId, role: "pemantau_dlh" }] };
});

describe("push", () => {
  test("accepts a valid intake and computes net weight", async () => {
    const op = intakeOp();
    const [result] = await push(petugas, [op]);
    expect(result.status).toBe("accepted");
    const [row] = await db
      .select()
      .from(schema.intake)
      .where(eq(schema.intake.id, (op.payload as { id: string }).id));
    expect(row.netDag).toBe(5000);
    expect(row.recordedBy).toBe("u-petugas");
    expect(row.validationStatus).toBe("menunggu_validasi");
  });

  test("replaying the same op returns the same result and no duplicate row", async () => {
    const op = intakeOp({ grossDag: 7000, tareDag: 0 });
    const before = await countIntakes();
    const [first] = await push(petugas, [op]);
    const [second] = await push(petugas, [op]);
    const [third] = await push(petugas, [op]);
    expect(first.status).toBe("accepted");
    expect(second).toEqual(first);
    expect(third).toEqual(first);
    expect(await countIntakes()).toBe(before + 1);
  });

  test("hash ignores key order", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(
      canonicalJson({ a: { c: 3, d: 2 }, b: 1 }),
    );
  });

  test("same opId with a different payload is a conflict", async () => {
    const op = intakeOp({ grossDag: 8000, tareDag: 0 });
    await push(petugas, [op]);
    const changed = {
      ...op,
      payload: { ...(op.payload as object), grossDag: 8100 },
    };
    const [result] = await push(petugas, [changed]);
    expect(result.status).toBe("conflict");
  });

  test("50 ops in one push, all accepted once", async () => {
    const before = await countIntakes();
    const ops = Array.from({ length: 50 }, (_, i) =>
      intakeOp({ grossDag: 10_000 + i, tareDag: 0 }),
    );
    const results = await push(petugas, ops);
    expect(results.every((r) => r.status === "accepted")).toBe(true);
    await push(petugas, ops); // full replay after a "lost" response
    expect(await countIntakes()).toBe(before + 50);
  });

  test("rejects tare above gross", async () => {
    const [result] = await push(petugas, [
      intakeOp({ grossDag: 100, tareDag: 200 }),
    ]);
    expect(result.status).toBe("rejected");
    expect(result.errors?.join(" ")).toContain("Tara");
  });

  test("rejects a role without recording rights (DLH)", async () => {
    const [result] = await push(dlh, [intakeOp()]);
    expect(result.status).toBe("rejected");
  });

  test("rejects another facility (no membership)", async () => {
    const [result] = await push(petugas, [
      intakeOp({ facilityId: otherFacilityId, serviceAreaId: otherAreaId }),
    ]);
    expect(result.status).toBe("rejected");
  });

  test("rejects an area that belongs to a different facility", async () => {
    const [result] = await push(petugas, [
      intakeOp({ serviceAreaId: otherAreaId }),
    ]);
    expect(result.status).toBe("rejected");
  });

  test("revoked membership: a pending op is rejected on sync", async () => {
    const revoked: SyncUser = { id: "u-petugas", memberships: [] };
    const [result] = await push(revoked, [intakeOp()]);
    expect(result.status).toBe("rejected");
  });

  test("flags a likely duplicate (same load within 10 minutes)", async () => {
    const occurredAt = new Date().toISOString();
    const load = { grossDag: 3333, tareDag: 33, occurredAt };
    const [first] = await push(petugas, [intakeOp(load)]);
    const [second] = await push(petugas, [intakeOp(load)]);
    expect(first.record?.dupFlag).toBe(false);
    expect(second.status).toBe("accepted");
    expect(second.record?.dupFlag).toBe(true);
  });

  test("records the device and its reported pending count", async () => {
    const [row] = await db
      .select()
      .from(schema.device)
      .where(eq(schema.device.id, deviceId));
    expect(row.userId).toBe("u-petugas");
    expect(row.lastSyncAt).not.toBeNull();
  });
});

describe("push: residue shipment (FK05)", () => {
  const countResidues = async () =>
    (await db.select().from(schema.residueShipment)).length;

  test("accepts a shipment to a TPA; delivery and proof start pending", async () => {
    const op = residueOp();
    const [result] = await push(petugas, [op]);
    expect(result.status).toBe("accepted");
    const [row] = await db
      .select()
      .from(schema.residueShipment)
      .where(eq(schema.residueShipment.id, (op.payload as { id: string }).id));
    expect(row.weightDag).toBe(30_000);
    expect(row.deliveryStatus).toBe("menunggu_konfirmasi");
    expect(row.proofStatus).toBe("belum_lengkap");
    expect(row.validationStatus).toBe("menunggu_validasi");
  });

  test("replay is idempotent across entity types in one push", async () => {
    const ops = [residueOp({ weightDag: 12_345 }), intakeOp()];
    const before = await countResidues();
    const first = await push(petugas, ops);
    const second = await push(petugas, ops);
    expect(first.map((r) => r.status)).toEqual(["accepted", "accepted"]);
    expect(second).toEqual(first);
    expect(await countResidues()).toBe(before + 1);
  });

  test("rejects a destination that is not a TPA or hauler", async () => {
    const [result] = await push(petugas, [
      residueOp({ partnerId: pengepulId }),
    ]);
    expect(result.status).toBe("rejected");
    expect(result.errors?.join(" ")).toContain("TPA");
  });

  test("rejects a destination from another facility", async () => {
    const [result] = await push(petugas, [
      residueOp({ partnerId: otherTpaId }),
    ]);
    expect(result.status).toBe("rejected");
  });

  test("rejects zero weight and a missing crew name", async () => {
    const [zero] = await push(petugas, [residueOp({ weightDag: 0 })]);
    const [noCrew] = await push(petugas, [residueOp({ staffName: " " })]);
    expect(zero.status).toBe("rejected");
    expect(noCrew.status).toBe("rejected");
  });

  test("rejects DLH (no recording rights)", async () => {
    const [result] = await push(dlh, [residueOp()]);
    expect(result.status).toBe("rejected");
  });

  test("flags a likely duplicate shipment", async () => {
    const occurredAt = new Date().toISOString();
    const load = { weightDag: 22_222, occurredAt };
    const [first] = await push(petugas, [residueOp(load)]);
    const [second] = await push(petugas, [residueOp(load)]);
    expect(first.record?.dupFlag).toBe(false);
    expect(second.record?.dupFlag).toBe(true);
  });
});

describe("pull", () => {
  test("returns master data scoped to the user's facilities and own records", async () => {
    const data = await buildPull(db, petugas);
    expect(data.master.facilities.map((f) => f.id)).toEqual([facilityId]);
    expect(data.master.serviceAreas.map((a) => a.id)).toEqual([areaId]);
    expect(data.master.categories.length).toBe(1);
    expect(data.records.length).toBeGreaterThan(0);
    expect(data.master.partners.map((p) => p.id).sort()).toEqual(
      [tpaId, pengepulId].sort(),
    );
    const entities = new Set(data.records.map((r) => r.entity));
    expect(entities).toEqual(new Set(["intake", "residue_shipment"]));
  });
});

import { beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { count, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { v7 as uuidv7 } from "uuid";
import { canReadReports, canRecord, canViewFacility } from "@/lib/access";
import type { SyncOp } from "@/lib/sync-protocol";
import { findAttachment, processUpload } from "@/server/attachments/upload";
import * as schema from "@/server/db/schema";
import { confirmDelivery } from "@/server/delivery";
import {
  decideCorrection,
  requestCorrection,
} from "@/server/records/corrections";
import type { Actor } from "@/server/records/tables";
import { changeValidation } from "@/server/records/validation";
import { processPush } from "@/server/sync/push";

// PRD §16.4 NFK03: unauthorized-access scenarios, checked against the same
// functions the route handlers and server actions call. HTTP-level scenarios
// (anonymous requests, page guards, RustFS reachability) are in
// tests/e2e/security.spec.ts. Together they cover all 20.

const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
const deviceId = uuidv7();

let a: string; // facility A (the user's own)
let b: string; // facility B (someone else's)
let areaA: string;
let areaB: string;
let organikId: string;
let petugas: Actor;
let pjA: Actor;
let dlhA: Actor;
let revoked: Actor;
let recordB: string;
let residueB: string;
let attachmentB: string;

const now = () => new Date().toISOString();

const intakeOp = (facilityId: string, serviceAreaId: string): SyncOp => ({
  opId: uuidv7(),
  entity: "intake",
  kind: "create",
  createdAt: now(),
  payload: {
    id: uuidv7(),
    facilityId,
    occurredAt: now(),
    serviceAreaId,
    categoryId: organikId,
    containerId: null,
    grossDag: 2500,
    tareDag: 0,
    method: "ditimbang",
    note: null,
  },
});

async function push(user: Actor, ops: SyncOp[]) {
  return processPush({
    db,
    user,
    request: { deviceId, pending: ops.length, ops },
  });
}

async function intakeAt(user: Actor, facilityId: string, areaId: string) {
  const op = intakeOp(facilityId, areaId);
  const [r] = await push(user, [op]);
  expect(r.status).toBe("accepted");
  return (op.payload as { id: string }).id;
}

const intakeCount = async () =>
  (await db.select({ n: count() }).from(schema.intake))[0].n;

const statusOf = async (id: string) =>
  (
    await db
      .select({ s: schema.intake.validationStatus })
      .from(schema.intake)
      .where(eq(schema.intake.id, id))
  )[0].s;

const denied = { ok: false as const, message: "Akses ditolak." };

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [fa, fb] = await db
    .insert(schema.facility)
    .values([
      { code: "FA", name: "TPS A" },
      { code: "FB", name: "TPS B" },
    ])
    .returning();
  a = fa.id;
  b = fb.id;
  const areas = await db
    .insert(schema.serviceArea)
    .values([
      { facilityId: a, name: "RW A" },
      { facilityId: b, name: "RW B" },
    ])
    .returning();
  areaA = areas[0].id;
  areaB = areas[1].id;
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
  const [tpaB] = await db
    .insert(schema.partner)
    .values({ facilityId: b, name: "TPA B", type: "tpa" })
    .returning();
  await db.insert(schema.user).values([
    { id: "u-p", name: "Petugas A", email: "p@x.local", username: "p" },
    { id: "u-pja", name: "PJ A", email: "pja@x.local", username: "pja" },
    { id: "u-pjb", name: "PJ B", email: "pjb@x.local", username: "pjb" },
    { id: "u-d", name: "DLH A", email: "d@x.local", username: "d" },
    { id: "u-r", name: "Dicabut", email: "r@x.local", username: "r" },
  ]);
  petugas = {
    id: "u-p",
    isAdmin: false,
    memberships: [{ facilityId: a, role: "petugas" }],
  };
  pjA = {
    id: "u-pja",
    isAdmin: false,
    memberships: [{ facilityId: a, role: "penanggung_jawab" }],
  };
  const pjB: Actor = {
    id: "u-pjb",
    isAdmin: false,
    memberships: [{ facilityId: b, role: "penanggung_jawab" }],
  };
  dlhA = {
    id: "u-d",
    isAdmin: false,
    memberships: [{ facilityId: a, role: "pemantau_dlh" }],
  };
  // A revoked user keeps their session cookie until it expires, but the server
  // reloads memberships on every request: they come back empty.
  revoked = { id: "u-r", isAdmin: false, memberships: [] };

  recordB = await intakeAt(pjB, b, areaB);

  residueB = uuidv7();
  await db.insert(schema.residueShipment).values({
    id: residueB,
    facilityId: b,
    occurredAt: new Date(),
    weightDag: 1000,
    method: "perkiraan",
    partnerId: tpaB.id,
    staffName: "Sopir",
    recordedBy: "u-pjb",
    sourceOpId: uuidv7(),
  });
  attachmentB = uuidv7();
  await db.insert(schema.attachment).values({
    id: attachmentB,
    facilityId: b,
    entityType: "residue_shipment",
    entityId: residueB,
    kind: "bukti_residu",
    objectKey: `facility/${b}/residue_shipment/${residueB}/${attachmentB}.jpg`,
    mime: "image/jpeg",
    sizeBytes: 10,
    sha256: "0".repeat(64),
    uploadedBy: "u-pjb",
  });
});

describe("NFK03 petugas", () => {
  test("#5 petugas cannot validate a record", async () => {
    const id = await intakeAt(petugas, a, areaA);
    expect(
      await changeValidation({
        db,
        actor: petugas,
        type: "intake",
        ids: [id],
        action: "validasi",
      }),
    ).toEqual(denied);
    expect(await statusOf(id)).toBe("menunggu_validasi");
  });

  test("#6 petugas cannot approve a correction", async () => {
    const id = await intakeAt(petugas, a, areaA);
    const req = await requestCorrection({
      db,
      actor: petugas,
      type: "intake",
      id,
      proposed: {
        grossDag: 2600,
        tareDag: 0,
        categoryId: organikId,
        method: "ditimbang",
        note: null,
      },
      reason: "salah baca timbangan",
    });
    expect(req.ok).toBe(true);
    const [pending] = await db
      .select()
      .from(schema.correctionRequest)
      .where(eq(schema.correctionRequest.entityId, id));
    expect(
      await decideCorrection({
        db,
        actor: petugas,
        requestId: pending.id,
        approve: true,
      }),
    ).toMatchObject(denied);
    const [after] = await db
      .select()
      .from(schema.correctionRequest)
      .where(eq(schema.correctionRequest.id, pending.id));
    expect(after.status).toBe("menunggu");
  });

  test("#7 petugas cannot export reports (CSV route check)", () => {
    expect(canReadReports(petugas, a)).toBe(false);
  });

  test("#9 a push for another facility is rejected and writes nothing", async () => {
    const before = await intakeCount();
    const [r] = await push(petugas, [intakeOp(b, areaB)]);
    expect(r.status).toBe("rejected");
    expect(await intakeCount()).toBe(before);
  });

  test("#9b a facility A op cannot point at facility B's area", async () => {
    const [r] = await push(petugas, [intakeOp(a, areaB)]);
    expect(r.status).toBe("rejected");
  });

  test("#11 petugas cannot cancel a validated record directly", async () => {
    const id = await intakeAt(petugas, a, areaA);
    await changeValidation({
      db,
      actor: pjA,
      type: "intake",
      ids: [id],
      action: "validasi",
    });
    expect(
      await changeValidation({
        db,
        actor: petugas,
        type: "intake",
        ids: [id],
        action: "batalkan",
        reason: "mau saya hapus",
      }),
    ).toEqual(denied);
    expect(await statusOf(id)).toBe("tervalidasi");
  });

  test("#12 petugas cannot upload a photo to another facility's record", async () => {
    const bytes = new Uint8Array(100).fill(1);
    bytes.set([0xff, 0xd8, 0xff, 0xe0]);
    const r = await processUpload({
      db,
      user: petugas,
      bytes,
      put: async () => {
        throw new Error("must not reach storage");
      },
      meta: {
        attachmentId: uuidv7(),
        entityType: "residue_shipment",
        entityId: residueB,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      },
    });
    expect(r.status).toBe(403);
  });

  test("petugas cannot confirm another facility's delivery", async () => {
    expect(
      await confirmDelivery({
        db,
        actor: petugas,
        kind: "residue",
        id: residueB,
        outcome: "diterima",
        receivedWeightDag: null,
        note: null,
      }),
    ).toEqual(denied);
  });
});

describe("NFK03 PJ of another facility", () => {
  test("#13 PJ A cannot validate a facility B record", async () => {
    expect(
      await changeValidation({
        db,
        actor: pjA,
        type: "intake",
        ids: [recordB],
        action: "validasi",
      }),
    ).toEqual(denied);
    expect(await statusOf(recordB)).toBe("menunggu_validasi");
  });

  test("#14 PJ A cannot read facility B's report", () => {
    expect(canReadReports(pjA, a)).toBe(true);
    expect(canReadReports(pjA, b)).toBe(false);
  });
});

describe("NFK03 DLH (read-only)", () => {
  test("#16 any push from DLH is rejected and writes nothing", async () => {
    const before = await intakeCount();
    const results = await push(dlhA, [intakeOp(a, areaA), intakeOp(a, areaA)]);
    expect(results.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    expect(await intakeCount()).toBe(before);
    expect(canRecord(dlhA, a)).toBe(false);
  });

  test("#17 DLH cannot approve a correction", async () => {
    const id = await intakeAt(petugas, a, areaA);
    await requestCorrection({
      db,
      actor: petugas,
      type: "intake",
      id,
      proposed: {
        grossDag: 2700,
        tareDag: 0,
        categoryId: organikId,
        method: "ditimbang",
        note: null,
      },
      reason: "angka keliru",
    });
    const [pending] = await db
      .select()
      .from(schema.correctionRequest)
      .where(eq(schema.correctionRequest.entityId, id));
    expect(
      await decideCorrection({
        db,
        actor: dlhA,
        requestId: pending.id,
        approve: true,
      }),
    ).toMatchObject(denied);
  });

  test("#18 DLH cannot open a facility it was not granted", () => {
    expect(canReadReports(dlhA, a)).toBe(true);
    expect(canReadReports(dlhA, b)).toBe(false);
    expect(canViewFacility(dlhA, b)).toBe(false);
  });

  test("#19 DLH cannot download a non-granted facility's attachment", async () => {
    const found = await findAttachment(db, attachmentB);
    expect(found?.facilityId).toBe(b);
    expect(canViewFacility(dlhA, found?.facilityId ?? "")).toBe(false);
  });

  test("DLH cannot validate even at its own facility", async () => {
    const id = await intakeAt(petugas, a, areaA);
    expect(
      await changeValidation({
        db,
        actor: dlhA,
        type: "intake",
        ids: [id],
        action: "validasi",
      }),
    ).toEqual(denied);
  });
});

describe("NFK03 revoked user", () => {
  test("#20 pending offline ops from a revoked user are rejected", async () => {
    // Recorded while still a member, synced after the membership was revoked.
    const ops = [intakeOp(a, areaA), intakeOp(a, areaA), intakeOp(a, areaA)];
    const before = await intakeCount();
    const results = await push(revoked, ops);
    // "rejected" → the device moves each op to "Perlu diperiksa" (sync-engine).
    expect(results.every((r) => r.status === "rejected")).toBe(true);
    expect(results[0].errors?.[0]).toContain("tidak lagi punya izin");
    expect(await intakeCount()).toBe(before);
  });

  test("#20b a revoked user can see nothing", () => {
    expect(canViewFacility(revoked, a)).toBe(false);
    expect(canReadReports(revoked, a)).toBe(false);
    expect(canRecord(revoked, a)).toBe(false);
  });
});

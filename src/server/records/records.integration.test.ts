import { beforeAll, describe, expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { v7 as uuidv7 } from "uuid";
import type { SyncEntity, SyncOp } from "@/lib/sync-protocol";
import * as schema from "@/server/db/schema";
import { processPush } from "@/server/sync/push";
import { decideCorrection, requestCorrection } from "./corrections";
import { listRecords } from "./list";
import type { Actor } from "./tables";
import { changeValidation } from "./validation";

// PRD FK09: validation, cancellation, corrections, insert-only audit (NFK07).

const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
const deviceId = uuidv7();

let facilityId: string;
let otherFacilityId: string;
let areaId: string;
let organikId: string;
let plastikId: string;
let processId: string;
let komposId: string;
let petugas: Actor;
let pj: Actor;
let otherPj: Actor;
let dlh: Actor;

const now = () => new Date().toISOString();

async function create(entity: SyncEntity, payload: Record<string, unknown>) {
  const op: SyncOp = {
    opId: uuidv7(),
    entity,
    kind: "create",
    createdAt: now(),
    payload: { id: uuidv7(), facilityId, occurredAt: now(), ...payload },
  };
  const [result] = await processPush({
    db,
    user: petugas,
    request: { deviceId, pending: 1, ops: [op] },
  });
  expect(result.status).toBe("accepted");
  return (op.payload as { id: string }).id;
}

const intake = (gross = 5000, tare = 0) =>
  create("intake", {
    serviceAreaId: areaId,
    categoryId: organikId,
    containerId: null,
    grossDag: gross,
    tareDag: tare,
    method: "ditimbang",
    note: null,
  });

const statusOf = async (id: string) =>
  (
    await db
      .select({ s: schema.intake.validationStatus, v: schema.intake.version })
      .from(schema.intake)
      .where(eq(schema.intake.id, id))
  )[0];

const auditFor = (id: string) =>
  db.select().from(schema.auditLog).where(eq(schema.auditLog.entityId, id));

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [f1, f2] = await db
    .insert(schema.facility)
    .values([
      { code: "F1", name: "Satu" },
      { code: "F2", name: "Dua" },
    ])
    .returning();
  facilityId = f1.id;
  otherFacilityId = f2.id;
  const [area] = await db
    .insert(schema.serviceArea)
    .values({ facilityId, name: "RW 01" })
    .returning();
  areaId = area.id;
  const cats = await db
    .insert(schema.wasteCategory)
    .values([
      {
        code: "ORG",
        name: "Organik",
        group: "organik",
        colorToken: "cat-organik",
      },
      {
        code: "PLS",
        name: "Plastik",
        group: "anorganik",
        colorToken: "cat-plastik",
      },
    ])
    .returning();
  organikId = cats[0].id;
  plastikId = cats[1].id;
  const [proc] = await db
    .insert(schema.processType)
    .values({ name: "Pengomposan" })
    .returning();
  processId = proc.id;
  const [kompos] = await db
    .insert(schema.productType)
    .values({ name: "Kompos" })
    .returning();
  komposId = kompos.id;
  await db.insert(schema.user).values([
    { id: "u-p", name: "Petugas", email: "p@x.local", username: "p" },
    { id: "u-pj", name: "PJ", email: "pj@x.local", username: "pj" },
    { id: "u-pj2", name: "PJ Lain", email: "pj2@x.local", username: "pj2" },
    { id: "u-d", name: "DLH", email: "d@x.local", username: "d" },
  ]);
  petugas = {
    id: "u-p",
    isAdmin: false,
    memberships: [{ facilityId, role: "petugas" }],
  };
  pj = {
    id: "u-pj",
    isAdmin: false,
    memberships: [{ facilityId, role: "penanggung_jawab" }],
  };
  otherPj = {
    id: "u-pj2",
    isAdmin: false,
    memberships: [{ facilityId: otherFacilityId, role: "penanggung_jawab" }],
  };
  dlh = {
    id: "u-d",
    isAdmin: false,
    memberships: [{ facilityId, role: "pemantau_dlh" }],
  };
});

describe("audit trail", () => {
  test("every synced create writes an audit row with the op id", async () => {
    const id = await intake();
    const rows = await auditFor(id);
    expect(rows).toHaveLength(1);
    expect(rows[0].action).toBe("buat");
    expect(rows[0].opId).not.toBeNull();
    expect(rows[0].actorUserId).toBe("u-p");
  });

  test("audit_log rejects UPDATE and DELETE (insert-only)", async () => {
    const id = await intake();
    // db.execute returns a lazy query (thenable), so await it explicitly.
    const fails = async (query: PromiseLike<unknown>) => {
      try {
        await query;
        return false;
      } catch {
        return true;
      }
    };
    expect(
      await fails(
        db.execute(
          sql`UPDATE audit_log SET action = 'x' WHERE entity_id = ${id}`,
        ),
      ),
    ).toBe(true);
    expect(
      await fails(
        db.execute(sql`DELETE FROM audit_log WHERE entity_id = ${id}`),
      ),
    ).toBe(true);
    expect(await auditFor(id)).toHaveLength(1);
  });
});

describe("validation", () => {
  test("PJ validates in bulk; each record gets an audit row", async () => {
    const ids = [await intake(1000), await intake(2000), await intake(3000)];
    const result = await changeValidation({
      db,
      actor: pj,
      type: "intake",
      ids,
      action: "validasi",
    });
    expect(result).toEqual({ ok: true, changed: 3, skipped: 0 });
    for (const id of ids) {
      expect((await statusOf(id)).s).toBe("tervalidasi");
      const actions = (await auditFor(id)).map((a) => a.action);
      expect(actions).toEqual(["buat", "validasi"]);
    }
  });

  test("already-validated records are skipped, not re-audited", async () => {
    const id = await intake();
    await changeValidation({
      db,
      actor: pj,
      type: "intake",
      ids: [id],
      action: "validasi",
    });
    const again = await changeValidation({
      db,
      actor: pj,
      type: "intake",
      ids: [id],
      action: "validasi",
    });
    expect(again).toEqual({ ok: true, changed: 0, skipped: 1 });
    expect(await auditFor(id)).toHaveLength(2);
  });

  test("reject and cancel need a reason", async () => {
    const id = await intake();
    const r = await changeValidation({
      db,
      actor: pj,
      type: "intake",
      ids: [id],
      action: "tolak",
    });
    expect(r.ok).toBe(false);
    const ok = await changeValidation({
      db,
      actor: pj,
      type: "intake",
      ids: [id],
      action: "tolak",
      reason: "timbangan belum dikalibrasi",
    });
    expect(ok.ok).toBe(true);
    expect((await statusOf(id)).s).toBe("ditolak");
  });

  test("petugas, DLH and another facility's PJ cannot validate", async () => {
    const id = await intake();
    for (const actor of [petugas, dlh, otherPj]) {
      const r = await changeValidation({
        db,
        actor,
        type: "intake",
        ids: [id],
        action: "validasi",
      });
      expect(r).toEqual({ ok: false, message: "Akses ditolak." });
    }
    expect((await statusOf(id)).s).toBe("menunggu_validasi");
  });

  test("cancelled is final", async () => {
    const id = await intake();
    await changeValidation({
      db,
      actor: pj,
      type: "intake",
      ids: [id],
      action: "batalkan",
      reason: "salah input, dicatat ulang",
    });
    const r = await changeValidation({
      db,
      actor: pj,
      type: "intake",
      ids: [id],
      action: "validasi",
    });
    expect(r).toEqual({ ok: true, changed: 0, skipped: 1 });
    expect((await statusOf(id)).s).toBe("dibatalkan");
  });

  test("cancelling a batch stops it and cancels its loss", async () => {
    const batchId = await create("batch_start", {
      processTypeId: processId,
      inputs: [
        { categoryId: organikId, weightDag: 10_000, method: "ditimbang" },
      ],
      note: null,
    });
    const lossId = uuidv7();
    const finish: SyncOp = {
      opId: uuidv7(),
      entity: "batch_finish",
      kind: "create",
      createdAt: now(),
      payload: {
        id: batchId,
        facilityId,
        occurredAt: now(),
        products: [
          { productTypeId: komposId, weightDag: 4000, method: "ditimbang" },
        ],
        residue: null,
        loss: {
          id: lossId,
          weightDag: 6000,
          method: "perkiraan",
          reason: "susut air",
        },
        note: null,
      },
    };
    await processPush({
      db,
      user: petugas,
      request: { deviceId, pending: 1, ops: [finish] },
    });
    const r = await changeValidation({
      db,
      actor: pj,
      type: "batch",
      ids: [batchId],
      action: "batalkan",
      reason: "batch salah jenis proses",
    });
    expect(r.ok).toBe(true);
    const [loss] = await db
      .select()
      .from(schema.lossRecord)
      .where(eq(schema.lossRecord.id, lossId));
    expect(loss.validationStatus).toBe("dibatalkan");
    expect((await auditFor(lossId)).map((a) => a.action)).toContain("batalkan");
  });
});

describe("corrections", () => {
  test("request → approve writes a new version, validated, audited", async () => {
    const id = await intake(5000, 100);
    const req = await requestCorrection({
      db,
      actor: petugas,
      type: "intake",
      id,
      proposed: {
        grossDag: 5200,
        tareDag: 100,
        categoryId: plastikId,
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
    const decided = await decideCorrection({
      db,
      actor: pj,
      requestId: pending.id,
      approve: true,
    });
    expect(decided.ok).toBe(true);
    const [row] = await db
      .select()
      .from(schema.intake)
      .where(eq(schema.intake.id, id));
    expect(row.netDag).toBe(5100);
    expect(row.categoryId).toBe(plastikId);
    expect(row.version).toBe(2);
    expect(row.validationStatus).toBe("tervalidasi");
    const audit = (await auditFor(id)).find(
      (a) => a.action === "koreksi_disetujui",
    );
    expect((audit?.before as { grossDag: number }).grossDag).toBe(5000);
    expect((audit?.after as { grossDag: number }).grossDag).toBe(5200);
  });

  test("approval after the record changed is a version conflict", async () => {
    const id = await intake(4000);
    const base = {
      tareDag: 0,
      categoryId: organikId,
      method: "ditimbang",
      note: null,
    };
    await requestCorrection({
      db,
      actor: petugas,
      type: "intake",
      id,
      proposed: { ...base, grossDag: 4100 },
      reason: "koreksi pertama",
    });
    // Simulate an earlier approved change bumping the version.
    await db
      .update(schema.intake)
      .set({ version: 2 })
      .where(eq(schema.intake.id, id));
    const [req] = await db
      .select()
      .from(schema.correctionRequest)
      .where(eq(schema.correctionRequest.entityId, id));
    const r = await decideCorrection({
      db,
      actor: pj,
      requestId: req.id,
      approve: true,
    });
    expect(r.ok).toBe(false);
    const [after] = await db
      .select()
      .from(schema.correctionRequest)
      .where(eq(schema.correctionRequest.id, req.id));
    expect(after.status).toBe("konflik");
    expect((await statusOf(id)).v).toBe(2);
  });

  test("invalid proposals and duplicates are refused; rejection needs a reason", async () => {
    const id = await intake(3000);
    const bad = await requestCorrection({
      db,
      actor: petugas,
      type: "intake",
      id,
      proposed: {
        grossDag: 100,
        tareDag: 200,
        categoryId: organikId,
        method: "ditimbang",
        note: null,
      },
      reason: "tara",
    });
    expect(bad.ok).toBe(false);
    const proposal = {
      grossDag: 3100,
      tareDag: 0,
      categoryId: organikId,
      method: "ditimbang",
      note: null,
    };
    expect(
      (
        await requestCorrection({
          db,
          actor: petugas,
          type: "intake",
          id,
          proposed: proposal,
          reason: "angka",
        })
      ).ok,
    ).toBe(true);
    expect(
      (
        await requestCorrection({
          db,
          actor: petugas,
          type: "intake",
          id,
          proposed: proposal,
          reason: "angka",
        })
      ).ok,
    ).toBe(false);
    const [req] = await db
      .select()
      .from(schema.correctionRequest)
      .where(
        and(
          eq(schema.correctionRequest.entityId, id),
          eq(schema.correctionRequest.status, "menunggu"),
        ),
      );
    expect(
      (
        await decideCorrection({
          db,
          actor: pj,
          requestId: req.id,
          approve: false,
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await decideCorrection({
          db,
          actor: pj,
          requestId: req.id,
          approve: false,
          note: "angka sudah benar",
        })
      ).ok,
    ).toBe(true);
    expect((await statusOf(id)).v).toBe(1);
  });

  test("DLH cannot request; petugas cannot decide", async () => {
    const id = await intake(2500);
    const proposal = {
      grossDag: 2600,
      tareDag: 0,
      categoryId: organikId,
      method: "ditimbang",
      note: null,
    };
    expect(
      (
        await requestCorrection({
          db,
          actor: dlh,
          type: "intake",
          id,
          proposed: proposal,
          reason: "x y z",
        })
      ).ok,
    ).toBe(false);
    await requestCorrection({
      db,
      actor: petugas,
      type: "intake",
      id,
      proposed: proposal,
      reason: "angka",
    });
    const [req] = await db
      .select()
      .from(schema.correctionRequest)
      .where(eq(schema.correctionRequest.entityId, id));
    expect(
      (
        await decideCorrection({
          db,
          actor: petugas,
          requestId: req.id,
          approve: true,
        })
      ).message,
    ).toBe("Akses ditolak.");
  });
});

describe("clock skew (§7.2)", () => {
  test("a device clock more than 5 minutes ahead is flagged, not rejected", async () => {
    const ahead = (min: number) =>
      new Date(Date.now() + min * 60_000).toISOString();
    const skewed = await create("intake", {
      occurredAt: ahead(10),
      serviceAreaId: areaId,
      categoryId: organikId,
      containerId: null,
      grossDag: 1111,
      tareDag: 0,
      method: "ditimbang",
      note: null,
    });
    const fine = await create("intake", {
      occurredAt: ahead(1),
      serviceAreaId: areaId,
      categoryId: organikId,
      containerId: null,
      grossDag: 2222,
      tareDag: 0,
      method: "ditimbang",
      note: null,
    });
    const rows = await listRecords(db, {
      facilityIds: [facilityId],
      types: ["intake"],
      ids: [skewed, fine],
    });
    const flag = (id: string) => rows.find((r) => r.id === id)?.clockSkew;
    expect(flag(skewed)).toBe(true);
    expect(flag(fine)).toBe(false);
  });
});

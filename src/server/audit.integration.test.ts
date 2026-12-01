import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { and, eq, gt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { v7 as uuidv7 } from "uuid";
import type { SyncEntity, SyncOp } from "@/lib/sync-protocol";
import { processUpload } from "@/server/attachments/upload";
import * as schema from "@/server/db/schema";
import { confirmDelivery } from "@/server/delivery";
import { transitionIssue } from "@/server/issues";
import {
  decideCorrection,
  requestCorrection,
} from "@/server/records/corrections";
import type { Actor } from "@/server/records/tables";
import { changeValidation } from "@/server/records/validation";
import { processPush } from "@/server/sync/push";

// PRD §16.4 NFK07: 30 changes across create, validate, reject, cancel,
// correction request/approve/reject/conflict, delivery confirmation, proof
// upload and issue transitions. Each must leave a complete audit row (who, what,
// which record, which facility, when, and before/after or reason where the
// change has one). Then the audit itself must resist modification, including
// from a non-owner application database role.

const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
const deviceId = uuidv7();

let facilityId: string;
let areaId: string;
let organikId: string;
let processId: string;
let komposId: string;
let tpaId: string;
let pengepulId: string;
let petugas: Actor;
let pj: Actor;

type Expect = {
  entityId: string;
  action: string;
  actor: string;
  /** Rows this change must write (a cancelled batch also cancels its loss). */
  rows?: number;
  before?: boolean;
  after?: boolean;
  reason?: boolean;
  opId?: boolean;
};

/** Every change that passed, for the 30/30 count at the end. */
const ledger: string[] = [];
let lastAuditId = 0;

/** Run one change and assert the audit rows it wrote. */
async function audited(
  label: string,
  run: () => Promise<unknown>,
  want: Expect,
) {
  await run();
  const rows = await db
    .select()
    .from(schema.auditLog)
    .where(gt(schema.auditLog.id, lastAuditId))
    .orderBy(schema.auditLog.id);
  expect(rows).toHaveLength(want.rows ?? 1);
  const main = rows.find((r) => r.entityId === want.entityId);
  expect(main).toBeDefined();
  if (!main) return;
  expect(main.action).toBe(want.action);
  expect(main.actorUserId).toBe(want.actor);
  expect(main.facilityId).toBe(facilityId);
  expect(main.at).toBeInstanceOf(Date);
  expect(Date.now() - main.at.getTime()).toBeLessThan(60_000);
  if (want.before) expect(main.before).not.toBeNull();
  if (want.after) expect(main.after).not.toBeNull();
  if (want.reason) expect(main.reason?.trim().length ?? 0).toBeGreaterThan(0);
  if (want.opId) expect(main.opId).not.toBeNull();
  lastAuditId = rows[rows.length - 1].id;
  ledger.push(label);
}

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
const idOf = (o: SyncOp) => (o.payload as { id: string }).id;

async function push(o: SyncOp) {
  const [r] = await processPush({
    db,
    user: petugas,
    request: { deviceId, pending: 1, ops: [o] },
  });
  expect(r.status).toBe("accepted");
}

const intakeOp = (grossDag = 5000) =>
  op("intake", {
    serviceAreaId: areaId,
    categoryId: organikId,
    containerId: null,
    grossDag,
    tareDag: 0,
    method: "ditimbang",
    note: null,
  });
const residueOp = () =>
  op("residue_shipment", {
    partnerId: tpaId,
    weightDag: 30_000,
    method: "perkiraan",
    staffName: "Pak Sopir",
    vehicle: "H 1234 AB",
    note: null,
  });
const distributionOp = () =>
  op("distribution", {
    productTypeId: komposId,
    partnerId: pengepulId,
    weightDag: 12_000,
    method: "ditimbang",
    note: null,
  });
const lossOp = () =>
  op("loss", { weightDag: 500, method: "perkiraan", reason: "tumpah" });
const issueOp = () =>
  op("issue", {
    occurredAt: new Date(Date.now() - 3_600_000).toISOString(),
    type: "mesin_rusak",
    severity: "sedang",
    impact: "Mesin pencacah macet sejak pagi.",
  });

const validate = (
  type: Parameters<typeof changeValidation>[0]["type"],
  id: string,
  action: "validasi" | "tolak" | "batalkan" = "validasi",
  reason?: string,
) =>
  changeValidation({ db, actor: pj, type, ids: [id], action, reason }).then(
    (r) => expect(r).toMatchObject({ ok: true, changed: 1 }),
  );

const pendingCorrection = async (entityId: string) =>
  (
    await db
      .select()
      .from(schema.correctionRequest)
      .where(
        and(
          eq(schema.correctionRequest.entityId, entityId),
          eq(schema.correctionRequest.status, "menunggu"),
        ),
      )
  )[0];

const intakeProposal = (grossDag: number) => ({
  grossDag,
  tareDag: 0,
  categoryId: organikId,
  method: "ditimbang",
  note: null,
});

const ok = (p: Promise<{ ok: boolean }>) =>
  p.then((r) => expect(r.ok).toBe(true));

// Records reused across steps.
const ids: Record<string, string> = {};

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [f] = await db
    .insert(schema.facility)
    .values({ code: "F", name: "F" })
    .returning();
  facilityId = f.id;
  const [area] = await db
    .insert(schema.serviceArea)
    .values({ facilityId, name: "RW 01" })
    .returning();
  areaId = area.id;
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
  await db.insert(schema.membership).values([
    { userId: "u-p", facilityId, role: "petugas" },
    { userId: "u-pj", facilityId, role: "penanggung_jawab" },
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
});

describe("NFK07: 30 audited changes", () => {
  // ── Creates from the device (8) ─────────────────────────────────────
  test("01 create intake", async () => {
    const o = intakeOp();
    ids.intake = idOf(o);
    await audited("create intake", () => push(o), {
      entityId: ids.intake,
      action: "buat",
      actor: "u-p",
      after: true,
      opId: true,
    });
  });

  test("02 create residue shipment", async () => {
    const o = residueOp();
    ids.residue = idOf(o);
    await audited("create residue", () => push(o), {
      entityId: ids.residue,
      action: "buat",
      actor: "u-p",
      after: true,
      opId: true,
    });
  });

  test("03 create distribution", async () => {
    const o = distributionOp();
    ids.distribution = idOf(o);
    await audited("create distribution", () => push(o), {
      entityId: ids.distribution,
      action: "buat",
      actor: "u-p",
      after: true,
      opId: true,
    });
  });

  test("04 start batch", async () => {
    const o = op("batch_start", {
      processTypeId: processId,
      inputs: [
        { categoryId: organikId, weightDag: 30_000, method: "ditimbang" },
      ],
      note: null,
    });
    ids.batch = idOf(o);
    await audited("start batch", () => push(o), {
      entityId: ids.batch,
      action: "mulai",
      actor: "u-p",
      after: true,
      opId: true,
    });
  });

  test("05 finish batch", async () => {
    ids.batchLoss = uuidv7();
    const o = op("batch_finish", {
      id: ids.batch,
      products: [
        { productTypeId: komposId, weightDag: 12_000, method: "ditimbang" },
      ],
      residue: { weightDag: 2_000, method: "perkiraan" },
      loss: {
        id: ids.batchLoss,
        weightDag: 16_000,
        method: "perkiraan",
        reason: "susut kadar air",
      },
      note: null,
    });
    await audited("finish batch", () => push(o), {
      entityId: ids.batch,
      action: "selesai",
      actor: "u-p",
      after: true,
      opId: true,
    });
  });

  test("06 record loss", async () => {
    const o = lossOp();
    ids.loss = idOf(o);
    await audited("record loss", () => push(o), {
      entityId: ids.loss,
      action: "buat",
      actor: "u-p",
      after: true,
      opId: true,
    });
  });

  test("07 record stock count", async () => {
    const o = op("stock_count", {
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
      ],
    });
    ids.stock = idOf(o);
    await audited("record stock count", () => push(o), {
      entityId: ids.stock,
      action: "buat",
      actor: "u-p",
      after: true,
      opId: true,
    });
  });

  test("08 report issue", async () => {
    const o = issueOp();
    ids.issue = idOf(o);
    await audited("report issue", () => push(o), {
      entityId: ids.issue,
      action: "lapor",
      actor: "u-p",
      after: true,
      opId: true,
    });
  });

  // ── Validation (8) ──────────────────────────────────────────────────
  test("09 validate intake", async () => {
    await audited("validate intake", () => validate("intake", ids.intake), {
      entityId: ids.intake,
      action: "validasi",
      actor: "u-pj",
      before: true,
      after: true,
    });
  });

  test("10 validate distribution", async () => {
    await audited(
      "validate distribution",
      () => validate("distribution", ids.distribution),
      { entityId: ids.distribution, action: "validasi", actor: "u-pj" },
    );
  });

  test("11 validate residue shipment", async () => {
    await audited(
      "validate residue",
      () => validate("residue_shipment", ids.residue),
      { entityId: ids.residue, action: "validasi", actor: "u-pj" },
    );
  });

  test("12 validate stock count", async () => {
    await audited("validate stock", () => validate("stock_count", ids.stock), {
      entityId: ids.stock,
      action: "validasi",
      actor: "u-pj",
    });
  });

  test("13 reject loss (with reason)", async () => {
    await audited(
      "reject loss",
      () => validate("loss", ids.loss, "tolak", "berat tidak masuk akal"),
      { entityId: ids.loss, action: "tolak", actor: "u-pj", reason: true },
    );
  });

  test("14 re-validate the rejected loss", async () => {
    await audited("revalidate loss", () => validate("loss", ids.loss), {
      entityId: ids.loss,
      action: "validasi",
      actor: "u-pj",
    });
  });

  test("15 reject a second intake", async () => {
    const o = intakeOp(3000);
    await push(o);
    ids.intake2 = idOf(o);
    lastAuditId = await maxAuditId();
    await audited(
      "reject intake",
      () => validate("intake", ids.intake2, "tolak", "foto tidak sesuai"),
      { entityId: ids.intake2, action: "tolak", actor: "u-pj", reason: true },
    );
  });

  test("16 cancel the rejected intake", async () => {
    await audited(
      "cancel intake",
      () => validate("intake", ids.intake2, "batalkan", "dicatat ulang"),
      {
        entityId: ids.intake2,
        action: "batalkan",
        actor: "u-pj",
        reason: true,
      },
    );
  });

  // ── Corrections (6) ─────────────────────────────────────────────────
  test("17 request a correction", async () => {
    await audited(
      "request correction",
      () =>
        ok(
          requestCorrection({
            db,
            actor: petugas,
            type: "intake",
            id: ids.intake,
            proposed: intakeProposal(5200),
            reason: "salah baca timbangan",
          }),
        ),
      {
        entityId: ids.intake,
        action: "koreksi_diajukan",
        actor: "u-p",
        reason: true,
      },
    );
  });

  test("18 approve the correction (before/after kept)", async () => {
    const req = await pendingCorrection(ids.intake);
    await audited(
      "approve correction",
      () =>
        ok(
          decideCorrection({ db, actor: pj, requestId: req.id, approve: true }),
        ),
      {
        entityId: ids.intake,
        action: "koreksi_disetujui",
        actor: "u-pj",
        before: true,
        after: true,
      },
    );
    const [row] = await db
      .select()
      .from(schema.auditLog)
      .where(
        and(
          eq(schema.auditLog.entityId, ids.intake),
          eq(schema.auditLog.action, "koreksi_disetujui"),
        ),
      );
    expect((row.before as { grossDag: number }).grossDag).toBe(5000);
    expect((row.after as { grossDag: number }).grossDag).toBe(5200);
  });

  test("19 request a second correction", async () => {
    await audited(
      "request correction 2",
      () =>
        ok(
          requestCorrection({
            db,
            actor: petugas,
            type: "intake",
            id: ids.intake,
            proposed: intakeProposal(5300),
            reason: "masih keliru",
          }),
        ),
      { entityId: ids.intake, action: "koreksi_diajukan", actor: "u-p" },
    );
  });

  test("20 reject the correction (with note)", async () => {
    const req = await pendingCorrection(ids.intake);
    await audited(
      "reject correction",
      () =>
        ok(
          decideCorrection({
            db,
            actor: pj,
            requestId: req.id,
            approve: false,
            note: "angka v2 sudah benar",
          }),
        ),
      {
        entityId: ids.intake,
        action: "koreksi_ditolak",
        actor: "u-pj",
        reason: true,
      },
    );
  });

  test("21 request a correction on a distribution", async () => {
    await audited(
      "request correction 3",
      () =>
        ok(
          requestCorrection({
            db,
            actor: petugas,
            type: "distribution",
            id: ids.distribution,
            proposed: { weightDag: 11_500, method: "ditimbang", note: null },
            reason: "timbang ulang di pengepul",
          }),
        ),
      { entityId: ids.distribution, action: "koreksi_diajukan", actor: "u-p" },
    );
  });

  test("22 a stale correction is marked as a conflict, audited", async () => {
    const req = await pendingCorrection(ids.distribution);
    // Someone else changed the record after the request was made.
    await db
      .update(schema.distribution)
      .set({ version: 2 })
      .where(eq(schema.distribution.id, ids.distribution));
    await audited(
      "correction conflict",
      async () => {
        const r = await decideCorrection({
          db,
          actor: pj,
          requestId: req.id,
          approve: true,
        });
        expect(r.ok).toBe(false);
      },
      {
        entityId: ids.distribution,
        action: "koreksi_konflik",
        actor: "u-pj",
        before: true,
        after: true,
      },
    );
  });

  // ── Delivery confirmation (2) ───────────────────────────────────────
  test("23 confirm a distribution was received", async () => {
    await audited(
      "confirm distribution",
      () =>
        ok(
          confirmDelivery({
            db,
            actor: petugas,
            kind: "distribution",
            id: ids.distribution,
            outcome: "diterima",
            receivedWeightDag: 11_900,
            note: null,
          }),
        ),
      {
        entityId: ids.distribution,
        action: "konfirmasi_penerima",
        actor: "u-p",
        before: true,
        after: true,
      },
    );
  });

  test("24 record that the TPA refused a residue load", async () => {
    await audited(
      "refuse residue",
      () =>
        ok(
          confirmDelivery({
            db,
            actor: pj,
            kind: "residue",
            id: ids.residue,
            outcome: "ditolak_penerima",
            receivedWeightDag: null,
            note: "masih tercampur organik",
          }),
        ),
      {
        entityId: ids.residue,
        action: "konfirmasi_penerima",
        actor: "u-pj",
        reason: true,
      },
    );
  });

  // ── Proof photo (1) ─────────────────────────────────────────────────
  test("25 upload delivery proof", async () => {
    const bytes = new Uint8Array(500).fill(7);
    bytes.set([0xff, 0xd8, 0xff, 0xe0]);
    await audited(
      "upload proof",
      async () => {
        const r = await processUpload({
          db,
          user: petugas,
          bytes,
          put: async () => {},
          meta: {
            attachmentId: uuidv7(),
            entityType: "distribution",
            entityId: ids.distribution,
            sha256: createHash("sha256").update(bytes).digest("hex"),
          },
        });
        expect(r.status).toBe(200);
      },
      { entityId: ids.distribution, action: "unggah_bukti", actor: "u-p" },
    );
  });

  // ── Issue transitions (3) ───────────────────────────────────────────
  test("26 verify issue and assign PIC", async () => {
    await audited(
      "verify issue",
      () =>
        ok(
          transitionIssue({
            db,
            actor: pj,
            issueId: ids.issue,
            to: "diverifikasi",
            picUserId: "u-p",
          }),
        ),
      { entityId: ids.issue, action: "status_diverifikasi", actor: "u-pj" },
    );
  });

  test("27 mark issue handled", async () => {
    await audited(
      "handle issue",
      () =>
        ok(
          transitionIssue({
            db,
            actor: pj,
            issueId: ids.issue,
            to: "ditangani",
            note: "teknisi dipanggil",
          }),
        ),
      { entityId: ids.issue, action: "status_ditangani", actor: "u-pj" },
    );
  });

  test("28 close issue with action and date", async () => {
    await audited(
      "close issue",
      () =>
        ok(
          transitionIssue({
            db,
            actor: pj,
            issueId: ids.issue,
            to: "selesai",
            resolutionAction: "Pisau pencacah diganti",
            resolvedAt: new Date(),
          }),
        ),
      { entityId: ids.issue, action: "status_selesai", actor: "u-pj" },
    );
  });

  // ── Cancellation (2) ────────────────────────────────────────────────
  test("29 cancel a validated stock count", async () => {
    await audited(
      "cancel stock count",
      () => validate("stock_count", ids.stock, "batalkan", "opname diulang"),
      {
        entityId: ids.stock,
        action: "batalkan",
        actor: "u-pj",
        reason: true,
        before: true,
      },
    );
  });

  test("30 cancel a batch: the batch and its loss are both audited", async () => {
    await audited(
      "cancel batch",
      () => validate("batch", ids.batch, "batalkan", "jenis proses salah"),
      {
        entityId: ids.batch,
        action: "batalkan",
        actor: "u-pj",
        reason: true,
        rows: 2,
      },
    );
    const [lossAudit] = await db
      .select()
      .from(schema.auditLog)
      .where(
        and(
          eq(schema.auditLog.entityId, ids.batchLoss),
          eq(schema.auditLog.action, "batalkan"),
        ),
      );
    expect(lossAudit.reason).toContain("jenis proses salah");
  });

  test("30 of 30 changes audited", () => {
    expect(ledger).toHaveLength(30);
  });

  test("refused changes leave no audit row", async () => {
    const before = await maxAuditId();
    const r = await changeValidation({
      db,
      actor: petugas,
      type: "intake",
      ids: [ids.intake],
      action: "batalkan",
      reason: "coba hapus",
    });
    expect(r.ok).toBe(false);
    expect(await maxAuditId()).toBe(before);
  });
});

async function maxAuditId() {
  const [r] = await db
    .select({ id: sql<number>`coalesce(max(${schema.auditLog.id}), 0)::int` })
    .from(schema.auditLog);
  return r.id;
}

/** db.execute returns a lazy thenable; await it to see the error. */
async function fails(query: PromiseLike<unknown>) {
  try {
    await query;
    return false;
  } catch {
    return true;
  }
}

describe("NFK07: the audit cannot be altered", () => {
  test("even the table owner cannot UPDATE, DELETE or TRUNCATE", async () => {
    const before = await maxAuditId();
    expect(before).toBeGreaterThan(0);
    expect(
      await fails(db.execute(sql`UPDATE audit_log SET action = 'x'`)),
    ).toBe(true);
    expect(await fails(db.execute(sql`DELETE FROM audit_log`))).toBe(true);
    expect(await fails(db.execute(sql`TRUNCATE audit_log`))).toBe(true);
    expect(await maxAuditId()).toBe(before);
  });

  describe("as the application role", () => {
    beforeAll(async () => {
      // Production: the app connects as a role that can insert and read the
      // audit but does not own it (see docs/OPERATIONS.md).
      await db.execute(sql`CREATE ROLE sipilah_app NOLOGIN`);
      await db.execute(sql`GRANT USAGE ON SCHEMA public TO sipilah_app`);
      await db.execute(sql`GRANT SELECT, INSERT ON audit_log TO sipilah_app`);
      await db.execute(
        sql`GRANT USAGE ON SEQUENCE audit_log_id_seq TO sipilah_app`,
      );
      await db.execute(sql`SET ROLE sipilah_app`);
    });
    afterAll(async () => {
      await db.execute(sql`RESET ROLE`);
    });

    test("can append", async () => {
      const who = await db.execute<{ u: string }>(
        sql`SELECT current_user AS u`,
      );
      expect(who.rows[0].u).toBe("sipilah_app");
      const before = await maxAuditId();
      await db.execute(
        sql`INSERT INTO audit_log (entity_type, entity_id, action, actor_user_id)
            VALUES ('uji', 'x', 'buat', 'u-p')`,
      );
      expect(await maxAuditId()).toBe(before + 1);
    });

    test("cannot UPDATE, DELETE, TRUNCATE or switch off the trigger", async () => {
      const before = await maxAuditId();
      expect(
        await fails(db.execute(sql`UPDATE audit_log SET reason = 'diubah'`)),
      ).toBe(true);
      expect(await fails(db.execute(sql`DELETE FROM audit_log`))).toBe(true);
      expect(await fails(db.execute(sql`TRUNCATE audit_log`))).toBe(true);
      expect(
        await fails(
          db.execute(sql`ALTER TABLE audit_log DISABLE TRIGGER USER`),
        ),
      ).toBe(true);
      expect(await fails(db.execute(sql`DROP TABLE audit_log`))).toBe(true);
      expect(await maxAuditId()).toBe(before);
    });
  });
});

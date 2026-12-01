import { beforeAll, describe, expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { v7 as uuidv7 } from "uuid";
import { writeAudit } from "@/server/audit";
import * as schema from "@/server/db/schema";
import { processPush } from "@/server/sync/push";
import { deleteAudited } from "./deletion";

// FK12 delete: allowed only while nothing references the row; refused (and
// nothing changes) otherwise. Every delete leaves a "hapus" audit row with the
// deleted values, and audit rows survive their facility or account.

const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
let facilityId: string;
let usedArea: string;
let freeArea: string;
let scheduledArea: string;
let usedCategory: string;
let freeCategory: string;

const auditOf = (entityId: string) =>
  db
    .select()
    .from(schema.auditLog)
    .where(eq(schema.auditLog.entityId, entityId));

const del = (
  table: typeof schema.serviceArea | typeof schema.wasteCategory,
  entityType: string,
  id: string,
) =>
  deleteAudited(db, {
    entityType,
    entityId: id,
    actorUserId: "u-admin",
    remove: async (tx) =>
      (await tx.delete(table).where(eq(table.id, id)).returning())[0],
  });

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [f] = await db
    .insert(schema.facility)
    .values({ code: "F", name: "F" })
    .returning();
  facilityId = f.id;
  await db.insert(schema.user).values([
    { id: "u-admin", name: "Admin", email: "a@x.local", username: "admin" },
    { id: "u-p", name: "Petugas", email: "p@x.local", username: "p" },
    { id: "u-new", name: "Baru", email: "n@x.local", username: "baru" },
  ]);
  await db.insert(schema.membership).values([
    { userId: "u-p", facilityId, role: "petugas" },
    { userId: "u-new", facilityId, role: "petugas" },
  ]);
  const areas = await db
    .insert(schema.serviceArea)
    .values([
      { facilityId, name: "RW 01" },
      { facilityId, name: "RW 02" },
      { facilityId, name: "RW 03" },
    ])
    .returning();
  [usedArea, freeArea, scheduledArea] = areas.map((a) => a.id);
  await db.insert(schema.serviceSchedule).values({
    facilityId,
    serviceAreaId: scheduledArea,
    weekday: 1,
    startTime: "07:00",
    endTime: "09:00",
  });
  const cats = await db
    .insert(schema.wasteCategory)
    .values([
      {
        code: "ORG",
        name: "Organik",
        group: "organik",
        colorToken: "cat-organik",
      },
      { code: "KCA", name: "Kaca", group: "anorganik", colorToken: "cat-kaca" },
    ])
    .returning();
  [usedCategory, freeCategory] = cats.map((c) => c.id);

  const [r] = await processPush({
    db,
    user: {
      id: "u-p",
      memberships: [{ facilityId, role: "petugas" }],
    },
    request: {
      deviceId: uuidv7(),
      pending: 1,
      ops: [
        {
          opId: uuidv7(),
          entity: "intake",
          kind: "create",
          createdAt: new Date().toISOString(),
          payload: {
            id: uuidv7(),
            facilityId,
            occurredAt: new Date().toISOString(),
            serviceAreaId: usedArea,
            categoryId: usedCategory,
            containerId: null,
            grossDag: 1000,
            tareDag: 0,
            method: "ditimbang",
            note: null,
          },
        },
      ],
    },
  });
  expect(r.status).toBe("accepted");
});

describe("delete master data", () => {
  test("an unused item is deleted and audited with its values", async () => {
    expect(await del(schema.serviceArea, "master_area", freeArea)).toEqual({
      ok: true,
    });
    const rows = await db
      .select()
      .from(schema.serviceArea)
      .where(eq(schema.serviceArea.id, freeArea));
    expect(rows).toHaveLength(0);
    const [audit] = await auditOf(freeArea);
    expect(audit.action).toBe("hapus");
    expect(audit.facilityId).toBe(facilityId);
    expect((audit.before as { name: string }).name).toBe("RW 02");
  });

  test("an item used by a record is refused and nothing changes", async () => {
    expect(await del(schema.serviceArea, "master_area", usedArea)).toEqual({
      ok: false,
      reason: "in_use",
    });
    expect(
      await del(schema.wasteCategory, "master_category", usedCategory),
    ).toEqual({ ok: false, reason: "in_use" });
    const still = await db
      .select()
      .from(schema.serviceArea)
      .where(eq(schema.serviceArea.id, usedArea));
    expect(still).toHaveLength(1);
    expect(await auditOf(usedArea)).toHaveLength(0);
  });

  test("an item used by other master data (a schedule) is refused", async () => {
    expect(await del(schema.serviceArea, "master_area", scheduledArea)).toEqual(
      { ok: false, reason: "in_use" },
    );
  });

  test("an unused global category is deleted; a missing one is not_found", async () => {
    expect(
      await del(schema.wasteCategory, "master_category", freeCategory),
    ).toEqual({ ok: true });
    expect(
      await del(schema.wasteCategory, "master_category", freeCategory),
    ).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("delete facilities and accounts", () => {
  test("a facility with members or data is refused", async () => {
    const r = await deleteAudited(db, {
      entityType: "facility",
      entityId: facilityId,
      actorUserId: "u-admin",
      facilityId,
      remove: async (tx) =>
        (
          await tx
            .delete(schema.facility)
            .where(eq(schema.facility.id, facilityId))
            .returning()
        )[0],
    });
    expect(r).toEqual({ ok: false, reason: "in_use" });
  });

  test("an empty facility is deleted; its audit history stays", async () => {
    const [f] = await db
      .insert(schema.facility)
      .values({ code: "KOSONG", name: "Kosong" })
      .returning();
    await writeAudit(db, {
      facilityId: f.id,
      entityType: "facility",
      entityId: f.id,
      action: "buat",
      actorUserId: "u-admin",
    });
    const r = await deleteAudited(db, {
      entityType: "facility",
      entityId: f.id,
      actorUserId: "u-admin",
      facilityId: f.id,
      remove: async (tx) =>
        (
          await tx
            .delete(schema.facility)
            .where(eq(schema.facility.id, f.id))
            .returning()
        )[0],
    });
    expect(r).toEqual({ ok: true });
    expect((await auditOf(f.id)).map((a) => a.action)).toEqual([
      "buat",
      "hapus",
    ]);
  });

  const deleteUser = (id: string) =>
    deleteAudited(db, {
      entityType: "user",
      entityId: id,
      actorUserId: "u-admin",
      facilityId: null,
      remove: async (tx) =>
        (
          await tx
            .delete(schema.user)
            .where(eq(schema.user.id, id))
            .returning({ id: schema.user.id, name: schema.user.name })
        )[0],
    });

  test("an account that recorded something is refused", async () => {
    expect(await deleteUser("u-p")).toEqual({ ok: false, reason: "in_use" });
  });

  test("an unused account is deleted with its memberships; audit by it survives", async () => {
    await writeAudit(db, {
      facilityId,
      entityType: "master_area",
      entityId: "x",
      action: "aktifkan",
      actorUserId: "u-new",
    });
    expect(await deleteUser("u-new")).toEqual({ ok: true });
    const memberships = await db
      .select()
      .from(schema.membership)
      .where(eq(schema.membership.userId, "u-new"));
    expect(memberships).toHaveLength(0);
    const byThem = await db
      .select()
      .from(schema.auditLog)
      .where(
        and(
          eq(schema.auditLog.actorUserId, "u-new"),
          eq(schema.auditLog.action, "aktifkan"),
        ),
      );
    expect(byThem).toHaveLength(1);
  });
});

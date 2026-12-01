import { beforeAll, describe, expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { v7 as uuidv7 } from "uuid";
import * as schema from "@/server/db/schema";
import { notificationsFor } from "@/server/notifications";
import { getRecordDetail } from "@/server/records/detail";
import type { Actor } from "@/server/records/tables";
import { changeValidation } from "@/server/records/validation";
import { setupSteps } from "@/server/setup";
import { processPush } from "@/server/sync/push";

// Bell notifications, the "Siapkan TPS 3R" checklist and the record detail
// page's scoping, on PGlite.

const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
let a: string;
let b: string;
let areaA: string;
let organik: string;
let petugas: Actor;
let pj: Actor;
let dlh: Actor;
let recordA: string;

async function intake(gross: number) {
  const id = uuidv7();
  const [r] = await processPush({
    db,
    user: petugas,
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
            id,
            facilityId: a,
            occurredAt: new Date().toISOString(),
            serviceAreaId: areaA,
            categoryId: organik,
            containerId: null,
            grossDag: gross,
            tareDag: 0,
            method: "ditimbang",
            note: null,
          },
        },
      ],
    },
  });
  expect(r.status).toBe("accepted");
  return id;
}

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [fa, fb] = await db
    .insert(schema.facility)
    .values([
      { code: "FA", name: "A" },
      { code: "FB", name: "B" },
    ])
    .returning();
  a = fa.id;
  b = fb.id;
  const [area] = await db
    .insert(schema.serviceArea)
    .values({ facilityId: a, name: "RW 01" })
    .returning();
  areaA = area.id;
  const [cat] = await db
    .insert(schema.wasteCategory)
    .values({
      code: "ORG",
      name: "Organik",
      group: "organik",
      colorToken: "cat-organik",
    })
    .returning();
  organik = cat.id;
  await db.insert(schema.user).values([
    { id: "u-p", name: "Petugas", email: "p@x.local", username: "p" },
    { id: "u-pj", name: "PJ", email: "pj@x.local", username: "pj" },
    { id: "u-d", name: "DLH", email: "d@x.local", username: "d" },
  ]);
  await db.insert(schema.membership).values([
    { userId: "u-p", facilityId: a, role: "petugas" },
    { userId: "u-pj", facilityId: a, role: "penanggung_jawab" },
    { userId: "u-d", facilityId: a, role: "pemantau_dlh" },
  ]);
  petugas = {
    id: "u-p",
    isAdmin: false,
    memberships: [{ facilityId: a, role: "petugas" }],
  };
  pj = {
    id: "u-pj",
    isAdmin: false,
    memberships: [{ facilityId: a, role: "penanggung_jawab" }],
  };
  dlh = {
    id: "u-d",
    isAdmin: false,
    memberships: [{ facilityId: a, role: "pemantau_dlh" }],
  };
  recordA = await intake(2000);
  await intake(3000);
});

describe("notification bell", () => {
  test("PJ sees pending validations; petugas and DLH do not", async () => {
    const forPj = await notificationsFor(db, pj);
    expect(forPj.find((n) => n.key === "validasi")?.count).toBe(2);
    expect(
      (await notificationsFor(db, petugas)).map((n) => n.key),
    ).not.toContain("validasi");
    expect((await notificationsFor(db, dlh)).map((n) => n.key)).not.toContain(
      "validasi",
    );
  });

  test("a rejected record notifies its petugas; DLH sees open high issues", async () => {
    await changeValidation({
      db,
      actor: pj,
      type: "intake",
      ids: [recordA],
      action: "tolak",
      reason: "timbangan salah",
    });
    const mine = await notificationsFor(db, petugas);
    expect(mine.find((n) => n.key === "ditolak")?.count).toBe(1);

    await db.insert(schema.issue).values({
      id: uuidv7(),
      facilityId: a,
      occurredAt: new Date(),
      type: "mesin_rusak",
      severity: "tinggi",
      impact: "Mesin pencacah mati.",
      recordedBy: "u-p",
      sourceOpId: uuidv7(),
    });
    expect(
      (await notificationsFor(db, dlh)).find((n) => n.key === "kendala-tinggi")
        ?.count,
    ).toBe(1);
    expect(
      (await notificationsFor(db, pj)).find((n) => n.key === "kendala-baru")
        ?.count,
    ).toBe(1);
  });
});

describe("Siapkan TPS 3R", () => {
  test("reports what is missing; the admin-only step is a link only for admins", async () => {
    const steps = await setupSteps(db, a);
    const done = Object.fromEntries(steps.map((s) => [s.key, s.done]));
    expect(done.wilayah).toBe(true);
    expect(done.petugas).toBe(true);
    expect(done.kategori).toBe(false); // only one category
    expect(done.jadwal).toBe(false);
    expect(done.opname).toBe(false);
    expect(steps.find((s) => s.key === "petugas")?.href).toBeUndefined();
    const asAdmin = await setupSteps(db, a, { isAdmin: true });
    expect(asAdmin.find((s) => s.key === "petugas")?.href).toBe(
      "/app/admin/pengguna",
    );
    const empty = await setupSteps(db, b);
    expect(empty.every((s) => s.key === "kategori" || !s.done)).toBe(true);
  });
});

describe("record detail", () => {
  test("shows the record with its history to its facility", async () => {
    const detail = await getRecordDetail(db, {
      facilityIds: [a],
      type: "intake",
      id: recordA,
    });
    expect(detail?.record.id).toBe(recordA);
    expect(detail?.record.validationStatus).toBe("ditolak");
    expect(detail?.audit.map((r) => r.action)).toEqual(["tolak", "buat"]);
    expect(detail?.names[organik]).toBe("Organik");
  });

  test("another facility's record is reported missing", async () => {
    expect(
      await getRecordDetail(db, {
        facilityIds: [b],
        type: "intake",
        id: recordA,
      }),
    ).toBeNull();
    expect(
      await getRecordDetail(db, {
        facilityIds: null,
        type: "intake",
        id: recordA,
      }),
    ).not.toBeNull();
  });
});

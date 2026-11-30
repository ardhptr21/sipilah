import { beforeAll, describe, expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { v7 as uuidv7 } from "uuid";
import * as schema from "@/server/db/schema";
import type { Actor } from "@/server/records/tables";
import { processPush } from "@/server/sync/push";
import { transitionIssue } from "./issues";

// PRD FK07 / M03: issue flow, PIC, and "no selesai without action + date".

const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
let facilityId: string;
let petugas: Actor;
let pj: Actor;
let dlh: Actor;

async function report() {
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
          entity: "issue",
          kind: "create",
          createdAt: new Date().toISOString(),
          payload: {
            id,
            facilityId,
            occurredAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
            type: "timbangan_bermasalah",
            severity: "tinggi",
            impact: "Timbangan tidak stabil, angka loncat-loncat.",
          },
        },
      ],
    },
  });
  expect(r.status).toBe("accepted");
  return id;
}

const events = (id: string) =>
  db
    .select()
    .from(schema.issueEvent)
    .where(eq(schema.issueEvent.issueId, id))
    .orderBy(schema.issueEvent.at);

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [f] = await db
    .insert(schema.facility)
    .values({ code: "F", name: "F" })
    .returning();
  facilityId = f.id;
  await db.insert(schema.user).values([
    { id: "u-p", name: "Petugas", email: "p@x.local", username: "p" },
    { id: "u-pj", name: "PJ", email: "pj@x.local", username: "pj" },
    { id: "u-d", name: "DLH", email: "d@x.local", username: "d" },
  ]);
  await db.insert(schema.membership).values([
    { userId: "u-p", facilityId, role: "petugas" },
    { userId: "u-pj", facilityId, role: "penanggung_jawab" },
    { userId: "u-d", facilityId, role: "pemantau_dlh" },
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
  dlh = {
    id: "u-d",
    isAdmin: false,
    memberships: [{ facilityId, role: "pemantau_dlh" }],
  };
});

describe("issue flow (FK07)", () => {
  test("report → verify (PIC) → handle → close with action and date", async () => {
    const id = await report();
    expect((await events(id)).map((e) => e.toStatus)).toEqual(["dilaporkan"]);

    expect(
      (
        await transitionIssue({
          db,
          actor: pj,
          issueId: id,
          to: "diverifikasi",
          picUserId: "u-p",
        })
      ).ok,
    ).toBe(true);
    expect(
      (
        await transitionIssue({
          db,
          actor: pj,
          issueId: id,
          to: "ditangani",
          note: "teknisi dipanggil",
        })
      ).ok,
    ).toBe(true);
    const done = await transitionIssue({
      db,
      actor: pj,
      issueId: id,
      to: "selesai",
      resolutionAction: "Timbangan dikalibrasi ulang oleh teknisi",
      resolvedAt: new Date(),
    });
    expect(done.ok).toBe(true);
    const history = await events(id);
    expect(history.map((e) => e.toStatus)).toEqual([
      "dilaporkan",
      "diverifikasi",
      "ditangani",
      "selesai",
    ]);
    expect(history[3].note).toContain("dikalibrasi");
    const audit = await db
      .select()
      .from(schema.auditLog)
      .where(eq(schema.auditLog.entityId, id));
    expect(audit.map((a) => a.action)).toEqual([
      "lapor",
      "status_diverifikasi",
      "status_ditangani",
      "status_selesai",
    ]);
  });

  test("cannot close without an action or a date (422)", async () => {
    const id = await report();
    await transitionIssue({
      db,
      actor: pj,
      issueId: id,
      to: "diverifikasi",
      picUserId: "u-p",
    });
    await transitionIssue({ db, actor: pj, issueId: id, to: "ditangani" });
    const noAction = await transitionIssue({
      db,
      actor: pj,
      issueId: id,
      to: "selesai",
      resolvedAt: new Date(),
    });
    expect(noAction).toMatchObject({ ok: false, status: 422 });
    const noDate = await transitionIssue({
      db,
      actor: pj,
      issueId: id,
      to: "selesai",
      resolutionAction: "sudah diperbaiki",
    });
    expect(noDate).toMatchObject({ ok: false, status: 422 });
    const future = await transitionIssue({
      db,
      actor: pj,
      issueId: id,
      to: "selesai",
      resolutionAction: "sudah diperbaiki",
      resolvedAt: new Date(Date.now() + 86_400_000),
    });
    expect(future).toMatchObject({ ok: false, status: 422 });
    const [row] = await db
      .select()
      .from(schema.issue)
      .where(eq(schema.issue.id, id));
    expect(row.status).toBe("ditangani");
  });

  test("the database refuses selesai without action/date even if the app forgets", async () => {
    const id = await report();
    let failed = false;
    try {
      await db.execute(
        sql`UPDATE issue SET status = 'selesai' WHERE id = ${id}`,
      );
    } catch {
      failed = true;
    }
    expect(failed).toBe(true);
  });

  test("steps cannot be skipped or reversed; verify needs a facility PIC", async () => {
    const id = await report();
    expect(
      await transitionIssue({ db, actor: pj, issueId: id, to: "ditangani" }),
    ).toMatchObject({ ok: false, status: 409 });
    expect(
      await transitionIssue({ db, actor: pj, issueId: id, to: "diverifikasi" }),
    ).toMatchObject({ ok: false, status: 422 });
    expect(
      await transitionIssue({
        db,
        actor: pj,
        issueId: id,
        to: "diverifikasi",
        picUserId: "nobody",
      }),
    ).toMatchObject({ ok: false, status: 422 });
    // DLH monitors are not assignable as PIC.
    expect(
      await transitionIssue({
        db,
        actor: pj,
        issueId: id,
        to: "diverifikasi",
        picUserId: "u-d",
      }),
    ).toMatchObject({ ok: false, status: 422 });
  });

  test("petugas and DLH cannot change status", async () => {
    const id = await report();
    for (const actor of [petugas, dlh]) {
      expect(
        await transitionIssue({
          db,
          actor,
          issueId: id,
          to: "diverifikasi",
          picUserId: "u-p",
        }),
      ).toMatchObject({ ok: false, status: 403 });
    }
  });
});

describe("issue close timing", () => {
  test("closing in the same minute it was reported is allowed", async () => {
    const id = await report();
    const [row] = await db
      .select()
      .from(schema.issue)
      .where(eq(schema.issue.id, id));
    await transitionIssue({
      db,
      actor: pj,
      issueId: id,
      to: "diverifikasi",
      picUserId: "u-p",
    });
    await transitionIssue({ db, actor: pj, issueId: id, to: "ditangani" });
    // The datetime-local input drops the seconds.
    const sameMinute = new Date(
      Math.floor(row.occurredAt.getTime() / 60_000) * 60_000,
    );
    const r = await transitionIssue({
      db,
      actor: pj,
      issueId: id,
      to: "selesai",
      resolutionAction: "langsung diperbaiki",
      resolvedAt: sameMinute,
    });
    expect(r.ok).toBe(true);
  });
});

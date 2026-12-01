import { beforeAll, describe, expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { operatingDays, parsePeriod } from "@/lib/period";
import { writeAudit } from "@/server/audit";
import { auditChanges, listAudit } from "@/server/audit-queries";
import { closureDates } from "@/server/dashboard";
import * as schema from "@/server/db/schema";

// /app/audit scoping and paging (PRD FK09, NFK03) and closures feeding
// operating days (PRD §7.2).

const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
let a: string;
let b: string;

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
  await db
    .insert(schema.user)
    .values({ id: "u", name: "PJ", email: "u@x.local", username: "u" });
  // 30 rows at A, 5 at B, 2 global (facility null).
  await writeAudit(
    db,
    Array.from({ length: 30 }, (_, i) => ({
      facilityId: a,
      entityType: "intake",
      entityId: `a-${i % 3}`,
      action: "validasi",
      actorUserId: "u",
    })),
  );
  await writeAudit(
    db,
    Array.from({ length: 5 }, (_, i) => ({
      facilityId: b,
      entityType: "intake",
      entityId: `b-${i}`,
      action: "validasi",
      actorUserId: "u",
    })),
  );
  await writeAudit(db, [
    {
      facilityId: null,
      entityType: "master_category",
      entityId: "c-1",
      action: "nonaktifkan",
      after: { active: false },
      actorUserId: "u",
    },
    {
      facilityId: null,
      entityType: "master_category",
      entityId: "c-2",
      action: "aktifkan",
      actorUserId: "u",
    },
  ]);
});

describe("audit viewer", () => {
  test("a facility A viewer sees A and global rows, never B", async () => {
    const { rows } = await listAudit(db, { facilityIds: [a], limit: 200 });
    expect(rows).toHaveLength(32);
    expect(rows.some((r) => r.facilityId === b)).toBe(false);
    expect(rows.filter((r) => r.facilityId === null)).toHaveLength(2);
  });

  test("asking for facility B outside one's scope returns nothing", async () => {
    const { rows } = await listAudit(db, { facilityIds: [a], facilityId: b });
    expect(rows).toHaveLength(0);
  });

  test("no facilities, no rows; admin (null) sees everything", async () => {
    expect((await listAudit(db, { facilityIds: [] })).rows).toHaveLength(0);
    const all = await listAudit(db, { facilityIds: null, limit: 200 });
    expect(all.rows).toHaveLength(37);
  });

  test("newest first, paged without gaps or repeats", async () => {
    const seen: number[] = [];
    let beforeId: number | undefined;
    for (let page = 0; page < 10; page++) {
      const r = await listAudit(db, {
        facilityIds: [a],
        facilityId: a,
        limit: 12,
        beforeId,
      });
      seen.push(...r.rows.map((x) => x.id));
      if (!r.nextBeforeId) break;
      beforeId = r.nextBeforeId;
    }
    expect(seen).toHaveLength(30);
    expect(new Set(seen).size).toBe(30);
    expect([...seen].sort((x, y) => y - x)).toEqual(seen);
  });

  test("filter by record id and type", async () => {
    const byId = await listAudit(db, { facilityIds: [a], entityId: "a-1" });
    expect(byId.rows).toHaveLength(10);
    const byType = await listAudit(db, {
      facilityIds: [a],
      entityType: "master_category",
    });
    expect(byType.rows.map((r) => r.entityId).sort()).toEqual(["c-1", "c-2"]);
    expect(byType.rows[0].actorName).toBe("PJ");
  });

  test("auditChanges lists only fields that changed", () => {
    expect(
      auditChanges(
        { grossDag: 5000, tareDag: 0, note: null },
        { grossDag: 5200, tareDag: 0, note: null },
      ),
    ).toEqual([{ field: "grossDag", before: 5000, after: 5200 }]);
    expect(auditChanges(null, { active: false })).toEqual([
      { field: "active", before: undefined, after: false },
    ]);
  });
});

describe("closures → operating days", () => {
  test("only active closures of that facility inside the period count", async () => {
    await db.insert(schema.facilityClosure).values([
      { facilityId: a, date: "2026-11-17", reason: "Libur nasional" },
      { facilityId: a, date: "2026-11-25", reason: "Perbaikan mesin" },
      {
        facilityId: a,
        date: "2026-11-26",
        reason: "Dibatalkan",
        active: false,
      },
      { facilityId: a, date: "2026-12-01", reason: "Bulan lain" },
      { facilityId: b, date: "2026-11-18", reason: "TPS lain" },
    ]);
    const nov = parsePeriod("bulan", "2026-11-01");
    const dates = await closureDates(db, a, nov);
    expect(dates.sort()).toEqual(["2026-11-17", "2026-11-25"]);
    expect(
      operatingDays(nov, dates, new Date("2026-12-15T00:00:00Z")).operating,
    ).toBe(28);
  });

  test("one closure per facility per day; a reason is required", async () => {
    let duplicate = false;
    try {
      await db
        .insert(schema.facilityClosure)
        .values({ facilityId: a, date: "2026-11-17", reason: "lagi" });
    } catch {
      duplicate = true;
    }
    expect(duplicate).toBe(true);
    let blank = false;
    try {
      await db
        .insert(schema.facilityClosure)
        .values({ facilityId: a, date: "2026-11-19", reason: "  " });
    } catch {
      blank = true;
    }
    expect(blank).toBe(true);
  });
});

/**
 * Load-test data for NFK01 (PRD §16.4): N validated intakes spread over the last
 * 90 days at one facility, so the k6 run and the monthly report work against a
 * realistic table size.
 *
 *   bun run scripts/seed-load.ts --yes [--transactions 10000] [--facility TPS3R-PILOT]
 *
 * Use a dedicated load-test database, not the shared dev DB: the rows are real
 * validated records and show up in every report. Refuses NODE_ENV=production.
 */
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/server/db/schema";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed load data with NODE_ENV=production.");
  process.exit(1);
}
if (!args.includes("--yes")) {
  console.error(
    "This inserts thousands of validated records. Re-run with --yes on a load-test database.",
  );
  process.exit(1);
}

const total = Number(flag("--transactions") ?? 10_000);
const code = flag("--facility") ?? "TPS3R-PILOT";
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const client = postgres(url, { max: 1, onnotice: () => {} });
const db = drizzle(client, { schema, casing: "snake_case" });

const [facility] = await db
  .select({ id: schema.facility.id })
  .from(schema.facility)
  .where(eq(schema.facility.code, code));
if (!facility)
  throw new Error(`Facility ${code} not found. Run db:seed first.`);

const areas = await db
  .select({ id: schema.serviceArea.id })
  .from(schema.serviceArea)
  .where(
    and(
      eq(schema.serviceArea.facilityId, facility.id),
      eq(schema.serviceArea.active, true),
    ),
  );
const categories = await db
  .select({ id: schema.wasteCategory.id })
  .from(schema.wasteCategory)
  .where(eq(schema.wasteCategory.active, true));
const [recorder] = await db
  .select({ userId: schema.membership.userId })
  .from(schema.membership)
  .where(
    and(
      eq(schema.membership.facilityId, facility.id),
      eq(schema.membership.role, "petugas"),
    ),
  )
  .limit(1);
if (!areas.length || !categories.length || !recorder) {
  throw new Error("Need areas, categories and a petugas. Run db:seed --demo.");
}

const DAY = 86_400_000;
const HOUR = 3_600_000;
const WIB = 7 * HOUR;
const now = Date.now();
const pick = <T>(list: T[], i: number) => list[i % list.length];
const BATCH = 1000;

for (let start = 0; start < total; start += BATCH) {
  const rows = Array.from(
    { length: Math.min(BATCH, total - start) },
    (_, k) => {
      const i = start + k;
      // Spread over 90 days, 06:00–14:00 WIB.
      const day = Math.floor((i / total) * 90);
      const t = now - (90 - day) * DAY;
      const wibMidnight = Math.floor((t + WIB) / DAY) * DAY - WIB;
      const occurredAt = new Date(
        wibMidnight + 6 * HOUR + ((i * 7919) % (8 * HOUR)),
      );
      const gross = 500 + ((i * 104_729) % 4500); // 5–50 kg
      return {
        id: randomUUID(),
        facilityId: facility.id,
        occurredAt,
        receivedAt: occurredAt,
        serviceAreaId: pick(areas, i).id,
        categoryId: pick(categories, i * 3).id,
        grossDag: gross,
        tareDag: i % 4 === 0 ? 0 : 50,
        method: i % 5 === 0 ? ("perkiraan" as const) : ("ditimbang" as const),
        recordedBy: recorder.userId,
        validationStatus: "tervalidasi" as const,
        validatedBy: recorder.userId,
        validatedAt: occurredAt,
        sourceOpId: randomUUID(),
      };
    },
  );
  await db.insert(schema.intake).values(rows);
  process.stdout.write(`\r${start + rows.length}/${total}`);
}
console.log(`\n✓ ${total} validated intakes at ${code}`);
await client.end();

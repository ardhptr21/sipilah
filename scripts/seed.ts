/**
 * Seed the pilot facility and the first admin account. Safe to re-run.
 *
 *   bun run db:seed            # facility + admin
 *   bun run db:seed --demo     # also demo petugas / PJ / DLH accounts (synthetic data only)
 *
 * Env (from .env): DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL,
 *   SEED_ADMIN_USERNAME (default "admin"), SEED_ADMIN_PASSWORD, SEED_DEMO_PASSWORD.
 *
 * Development: passwords default to fixed values (admin12345 / demo12345) and are
 * re-applied to existing seeded accounts on every run, so the team shares one login set.
 * Production (NODE_ENV=production): empty passwords are generated randomly and
 * existing accounts are never touched.
 */
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { FacilityRole } from "@/lib/roles";
import { createAuth, placeholderEmail } from "@/server/auth/config";
import * as schema from "@/server/db/schema";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} (copy .env.example to .env)`);
  return value;
}

const isProduction = process.env.NODE_ENV === "production";
const DEV_ADMIN_PASSWORD = "admin12345";
const DEV_DEMO_PASSWORD = "demo12345";

const generated = () => randomBytes(9).toString("base64url");
const passwordFor = (env: string | undefined, devDefault: string) =>
  env || (isProduction ? generated() : devDefault);

const client = postgres(required("DATABASE_URL"), { max: 1 });
const db = drizzle(client, { schema, casing: "snake_case" });
const auth = createAuth({
  db,
  secret: required("BETTER_AUTH_SECRET"),
  baseURL: required("BETTER_AUTH_URL"),
});

async function ensureFacility() {
  const code = "TPS3R-PILOT";
  const [existing] = await db
    .select()
    .from(schema.facility)
    .where(eq(schema.facility.code, code));
  if (existing) return existing;
  const [created] = await db
    .insert(schema.facility)
    .values({
      code,
      name: "TPS 3R Pilot",
      kelurahan: "Belum ditentukan",
    })
    .returning();
  console.log(`✓ facility ${code} created`);
  return created;
}

async function ensureUser(input: {
  username: string;
  name: string;
  password: string;
  isAdmin: boolean;
}) {
  const [existing] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.username, input.username));
  if (existing) {
    if (isProduction) {
      console.log(`• @${input.username} already exists (password unchanged)`);
    } else {
      await setPassword(existing.id, input.password);
      console.log(
        `• @${input.username} already exists (dev password re-applied)`,
      );
    }
    return { id: existing.id, created: false };
  }
  // No headers → trusted server call (allowed by the admin plugin).
  const { user } = await auth.api.createUser({
    body: {
      email: placeholderEmail(input.username),
      password: input.password,
      name: input.name,
      role: input.isAdmin ? "admin" : "user",
      data: { username: input.username, displayUsername: input.username },
    },
  });
  console.log(`✓ @${input.username} created`);
  return { id: user.id, created: true };
}

/** Dev only: overwrite the credential password using Better Auth's own hasher. */
async function setPassword(userId: string, password: string) {
  const ctx = await auth.$context;
  const hash = await ctx.password.hash(password);
  await db
    .update(schema.account)
    .set({ password: hash })
    .where(
      and(
        eq(schema.account.userId, userId),
        eq(schema.account.providerId, "credential"),
      ),
    );
}

async function ensureMembership(
  userId: string,
  facilityId: string,
  role: FacilityRole,
) {
  await db
    .insert(schema.membership)
    .values({ userId, facilityId, role })
    .onConflictDoNothing();
}

const credentials: string[] = [];

try {
  const pilot = await ensureFacility();

  const adminUsername = (
    process.env.SEED_ADMIN_USERNAME || "admin"
  ).toLowerCase();
  const adminPassword = passwordFor(
    process.env.SEED_ADMIN_PASSWORD,
    DEV_ADMIN_PASSWORD,
  );
  const admin = await ensureUser({
    username: adminUsername,
    name: "Admin SiPilah",
    password: adminPassword,
    isAdmin: true,
  });
  if (admin.created || !isProduction)
    credentials.push(`admin   @${adminUsername} / ${adminPassword}`);

  if (process.argv.includes("--demo")) {
    const demoPassword = passwordFor(
      process.env.SEED_DEMO_PASSWORD,
      DEV_DEMO_PASSWORD,
    );
    const demos: { username: string; name: string; role: FacilityRole }[] = [
      { username: "petugas.demo", name: "Petugas Demo", role: "petugas" },
      {
        username: "pj.demo",
        name: "Penanggung Jawab Demo",
        role: "penanggung_jawab",
      },
      { username: "dlh.demo", name: "Pemantau DLH Demo", role: "pemantau_dlh" },
    ];
    for (const demo of demos) {
      const u = await ensureUser({
        ...demo,
        password: demoPassword,
        isAdmin: false,
      });
      await ensureMembership(u.id, pilot.id, demo.role);
      if (u.created || !isProduction)
        credentials.push(
          `${demo.role.padEnd(16)} @${demo.username} / ${demoPassword}`,
        );
    }
  }

  if (credentials.length > 0) {
    console.log(
      isProduction
        ? "\nNew accounts (shown once — store them safely, then change the passwords):"
        : "\nDev accounts:",
    );
    for (const line of credentials) console.log(`  ${line}`);
  }
} finally {
  await client.end();
}

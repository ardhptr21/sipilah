import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin, username } from "better-auth/plugins";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "@/server/db/schema";

// Shared Better Auth config. Kept free of "server-only" so scripts (seed) can reuse it;
// the app imports the instance from ./index.ts instead.

export const USERNAME_PATTERN = /^[a-z0-9._]{3,32}$/;

/** Placeholder email for staff accounts that have no email (Better Auth requires one). */
export function placeholderEmail(name: string) {
  return `${name}@pengguna.sipilah.local`;
}

export function createAuth(options: {
  // biome-ignore lint/suspicious/noExplicitAny: accepts any drizzle pg driver (postgres-js in app & scripts)
  db: PgDatabase<PgQueryResultHKT, any>;
  secret: string;
  baseURL: string;
  trustedOrigins?: string[];
  /** Disable only in tests. */
  rateLimit?: boolean;
}) {
  return betterAuth({
    appName: "SiPilah 3R",
    secret: options.secret,
    baseURL: options.baseURL,
    trustedOrigins: options.trustedOrigins,
    database: drizzleAdapter(options.db, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      // No public registration: accounts are created by an admin (PRD FK12).
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    session: {
      // Long-lived so an installed PWA stays signed in through offline shifts (PRD FK10).
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // refresh expiry at most once a day
    },
    rateLimit: {
      enabled: options.rateLimit ?? true,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/username": { window: 60, max: 5 },
        "/change-password": { window: 60, max: 5 },
      },
    },
    advanced: {
      database: { generateId: () => crypto.randomUUID() },
    },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 32,
        usernameValidator: (value) => USERNAME_PATTERN.test(value),
      }),
      admin({
        defaultRole: "user",
        adminRoles: ["admin"],
        bannedUserMessage:
          "Akun Anda dinonaktifkan. Hubungi admin atau penanggung jawab TPS 3R.",
      }),
      nextCookies(), // must be last: lets server actions set auth cookies
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

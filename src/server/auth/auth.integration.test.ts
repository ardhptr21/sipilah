import { beforeAll, describe, expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/server/db/schema";
import { createAuth, placeholderEmail } from "./config";

// End-to-end auth flow against an in-process Postgres (PGlite) using the real
// migrations and the real Better Auth config. No network or Docker needed.

const client = new PGlite();
const db = drizzle(client, { schema, casing: "snake_case" });
const BASE = "http://localhost:3000";
const auth = createAuth({
  db,
  secret: "test-secret-test-secret-test-secret",
  baseURL: BASE,
  rateLimit: false,
});

async function createStaff(
  username: string,
  password: string,
  isAdmin = false,
) {
  const { user } = await auth.api.createUser({
    body: {
      email: placeholderEmail(username),
      password,
      name: username,
      role: isAdmin ? "admin" : "user",
      data: { username, displayUsername: username },
    },
  });
  return user;
}

/** Sign in through the HTTP handler and return the session cookie header. */
async function signIn(username: string, password: string) {
  const res = await auth.handler(
    new Request(`${BASE}/api/auth/sign-in/username`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE },
      body: JSON.stringify({ username, password }),
    }),
  );
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  return {
    status: res.status,
    cookie,
    body: await res.json().catch(() => null),
  };
}

const sessionFor = (cookie: string) =>
  auth.api.getSession({ headers: new Headers({ cookie }) });

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  await createStaff("admin", "admin-password-1", true);
  await createStaff("budi", "budi-password-1");
});

describe("sign-in", () => {
  test("valid username + password creates a session", async () => {
    const { status, cookie } = await signIn("budi", "budi-password-1");
    expect(status).toBe(200);
    const session = await sessionFor(cookie);
    expect(session?.user.username).toBe("budi");
    expect(session?.user.role).toBe("user");
  });

  test("wrong password is rejected without a session", async () => {
    const { status, cookie } = await signIn("budi", "wrong-password");
    expect(status).toBe(401);
    expect(cookie).toBe("");
  });

  test("unknown username is rejected", async () => {
    const { status } = await signIn("nobody", "whatever-123");
    expect(status).toBe(401);
  });
});

describe("no public sign-up", () => {
  test("sign-up endpoint is disabled", async () => {
    const res = await auth.handler(
      new Request(`${BASE}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE },
        body: JSON.stringify({
          email: "x@example.com",
          password: "password-123",
          name: "x",
        }),
      }),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  test("a non-admin session cannot create users", async () => {
    const { cookie } = await signIn("budi", "budi-password-1");
    await expect(
      auth.api.createUser({
        headers: new Headers({ cookie }),
        body: {
          email: placeholderEmail("sneaky"),
          password: "sneaky-password-1",
          name: "sneaky",
          data: { username: "sneaky" },
        },
      }),
    ).rejects.toThrow();
  });
});

describe("admin controls", () => {
  test("ban revokes sessions and blocks sign-in; unban restores", async () => {
    await createStaff("sari", "sari-password-1");
    const admin = await signIn("admin", "admin-password-1");
    const sari = await signIn("sari", "sari-password-1");
    expect(await sessionFor(sari.cookie)).not.toBeNull();
    const userId = (await sessionFor(sari.cookie))?.user.id as string;

    await auth.api.banUser({
      headers: new Headers({ cookie: admin.cookie }),
      body: { userId },
    });
    expect(await sessionFor(sari.cookie)).toBeNull();
    const blocked = await signIn("sari", "sari-password-1");
    expect(blocked.status).toBe(403);

    await auth.api.unbanUser({
      headers: new Headers({ cookie: admin.cookie }),
      body: { userId },
    });
    expect((await signIn("sari", "sari-password-1")).status).toBe(200);
  });

  test("admin password reset replaces the old password", async () => {
    await createStaff("tono", "tono-password-1");
    const admin = await signIn("admin", "admin-password-1");
    const tono = await signIn("tono", "tono-password-1");
    const userId = (await sessionFor(tono.cookie))?.user.id as string;

    await auth.api.setUserPassword({
      headers: new Headers({ cookie: admin.cookie }),
      body: { userId, newPassword: "tono-password-2" },
    });
    expect((await signIn("tono", "tono-password-1")).status).toBe(401);
    expect((await signIn("tono", "tono-password-2")).status).toBe(200);
  });
});

describe("self-service", () => {
  test("change password requires the current password", async () => {
    await createStaff("wati", "wati-password-1");
    const { cookie } = await signIn("wati", "wati-password-1");

    await expect(
      auth.api.changePassword({
        headers: new Headers({ cookie }),
        body: {
          currentPassword: "wrong-one-1",
          newPassword: "wati-password-2",
        },
      }),
    ).rejects.toThrow();

    await auth.api.changePassword({
      headers: new Headers({ cookie }),
      body: {
        currentPassword: "wati-password-1",
        newPassword: "wati-password-2",
      },
    });
    expect((await signIn("wati", "wati-password-2")).status).toBe(200);
  });

  test("sign-out ends the session", async () => {
    const { cookie } = await signIn("budi", "budi-password-1");
    expect(await sessionFor(cookie)).not.toBeNull();
    await auth.api.signOut({ headers: new Headers({ cookie }) });
    expect(await sessionFor(cookie)).toBeNull();
  });
});

describe("rate limit", () => {
  test("repeated failed sign-ins are throttled (429)", async () => {
    const limited = createAuth({
      db,
      secret: "test-secret-test-secret-test-secret",
      baseURL: BASE,
    });
    const attempt = () =>
      limited.handler(
        new Request(`${BASE}/api/auth/sign-in/username`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: BASE,
            "x-forwarded-for": "203.0.113.7",
          },
          body: JSON.stringify({ username: "budi", password: "nope-nope-1" }),
        }),
      );
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await attempt()).status);
    expect(statuses).toContain(429);
  });
});

import { randomUUID } from "node:crypto";
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  request as playwrightRequest,
  test,
} from "@playwright/test";

// PRD §16.4 NFK03, HTTP-level scenarios against the running app. Scenarios that
// need two facilities (9, 11–13, 17, 19, 20) run on PGlite in
// src/server/security.integration.test.ts; together the two files cover all 20.

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3123";
const ANON = { cookies: [], origins: [] };

try {
  process.loadEnvFile(".env");
} catch {
  // No .env: the RustFS check below is skipped.
}

async function as(
  browser: Browser,
  who: "petugas" | "pj" | "dlh" | "anon",
): Promise<Page> {
  const context = await browser.newContext({
    baseURL: BASE,
    storageState: who === "anon" ? ANON : `tests/e2e/.auth/${who}.json`,
  });
  return context.newPage();
}

async function api(storage: string | typeof ANON): Promise<APIRequestContext> {
  return playwrightRequest.newContext({ baseURL: BASE, storageState: storage });
}

/** The pilot facility, as the petugas sees it in master data. */
async function pilotFacilityId() {
  const ctx = await api("tests/e2e/.auth/petugas.json");
  const res = await ctx.get("/api/sync/pull");
  expect(res.status()).toBe(200);
  const body = (await res.json()) as {
    master: { facilities: { id: string }[] };
  };
  await ctx.dispose();
  return body.master.facilities[0].id;
}

const intakeOp = (facilityId: string) => ({
  opId: randomUUID(),
  entity: "intake",
  kind: "create",
  createdAt: new Date().toISOString(),
  payload: {
    id: randomUUID(),
    facilityId,
    occurredAt: new Date().toISOString(),
    serviceAreaId: randomUUID(),
    categoryId: randomUUID(),
    containerId: null,
    grossDag: 1000,
    tareDag: 0,
    method: "ditimbang",
    note: null,
  },
});

test.describe("NFK03 anonymous", () => {
  test("#1 /app redirects to the sign-in page", async ({ browser }) => {
    const page = await as(browser, "anon");
    await page.goto("/app/ringkasan");
    await expect(page).toHaveURL(/\/masuk\?next=%2Fapp%2Fringkasan/);
    await page.context().close();
  });

  test("#2–#4 API calls without a session get 401", async () => {
    const ctx = await api(ANON);
    const push = await ctx.post("/api/sync/push", {
      data: { deviceId: randomUUID(), pending: 0, ops: [] },
    });
    expect(push.status()).toBe(401);
    expect((await ctx.get("/api/sync/pull")).status()).toBe(401);
    // Auth runs before parameter checks, so even a bad request says 401.
    expect((await ctx.get("/api/laporan")).status()).toBe(401);
    expect((await ctx.get(`/api/laporan?tps=${randomUUID()}`)).status()).toBe(
      401,
    );
    expect((await ctx.get(`/api/lampiran/${randomUUID()}`)).status()).toBe(401);
    expect((await ctx.post("/api/lampiran")).status()).toBe(401);
    await ctx.dispose();
  });

  test("#15 RustFS refuses anonymous access from outside the server", async () => {
    const endpoint = process.env.S3_ENDPOINT;
    const bucket = process.env.S3_BUCKET;
    test.skip(!endpoint || !bucket, "S3_ENDPOINT/S3_BUCKET not set");
    for (const url of [
      `${endpoint}/`,
      `${endpoint}/${bucket}/`,
      `${endpoint}/${bucket}/facility/`,
    ]) {
      const res = await fetch(url).catch(() => null);
      if (!res) continue; // unreachable also passes
      expect(res.status, url).toBe(403);
      expect(await res.text(), url).toContain("AccessDenied");
    }
  });
});

test.describe("NFK03 petugas", () => {
  test("#5 #6 #11 the validation page is closed to petugas", async ({
    browser,
  }) => {
    const page = await as(browser, "petugas");
    await page.goto("/app/validasi");
    await expect(
      page.getByRole("heading", { name: "Akses ditolak" }),
    ).toBeVisible();
    await page.context().close();
  });

  test("#7 petugas cannot export CSV (403)", async () => {
    const tps = await pilotFacilityId();
    const ctx = await api("tests/e2e/.auth/petugas.json");
    expect((await ctx.get(`/api/laporan?tps=${tps}`)).status()).toBe(403);
    await ctx.dispose();
  });

  test("#8 petugas cannot open master data", async ({ browser }) => {
    const page = await as(browser, "petugas");
    await page.goto("/app/master");
    await expect(
      page.getByRole("heading", { name: "Akses ditolak" }),
    ).toBeVisible();
    await page.context().close();
  });

  test("#9 a push for a facility the user is not in is rejected", async () => {
    const ctx = await api("tests/e2e/.auth/petugas.json");
    const res = await ctx.post("/api/sync/push", {
      data: {
        deviceId: randomUUID(),
        pending: 1,
        ops: [intakeOp(randomUUID())],
      },
    });
    expect(res.status()).toBe(200);
    const { results } = (await res.json()) as {
      results: { status: string }[];
    };
    expect(results[0].status).toBe("rejected");
    await ctx.dispose();
  });

  test("#10 a record outside the user's facilities is a 404", async ({
    browser,
  }) => {
    const page = await as(browser, "petugas");
    await page.goto(`/app/kendala/${randomUUID()}`);
    await expect(
      page.getByRole("heading", { name: "Halaman tidak ditemukan" }),
    ).toBeVisible();
    await page.context().close();
  });
});

test.describe("NFK03 PJ and DLH", () => {
  test("#14 PJ cannot read another facility's report (403)", async () => {
    const ctx = await api("tests/e2e/.auth/pj.json");
    expect((await ctx.get(`/api/laporan?tps=${randomUUID()}`)).status()).toBe(
      403,
    );
    // Its own facility works.
    const own = await ctx.get(`/api/laporan?tps=${await pilotFacilityId()}`);
    expect(own.status()).toBe(200);
    await ctx.dispose();
  });

  test("#16 every op pushed by DLH is rejected", async () => {
    const ctx = await api("tests/e2e/.auth/dlh.json");
    const tps = await pilotFacilityId();
    const res = await ctx.post("/api/sync/push", {
      data: {
        deviceId: randomUUID(),
        pending: 2,
        ops: [intakeOp(tps), intakeOp(tps)],
      },
    });
    const { results } = (await res.json()) as {
      results: { status: string; errors?: string[] }[];
    };
    expect(results.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    expect(results[0].errors?.[0]).toContain("izin mencatat");
    await ctx.dispose();
  });

  test("#17 DLH cannot open the validation page", async ({ browser }) => {
    const page = await as(browser, "dlh");
    await page.goto("/app/validasi");
    await expect(
      page.getByRole("heading", { name: "Akses ditolak" }),
    ).toBeVisible();
    await page.context().close();
  });

  test("#18 DLH cannot read a facility it was not granted", async ({
    browser,
  }) => {
    const ctx = await api("tests/e2e/.auth/dlh.json");
    expect((await ctx.get(`/api/laporan?tps=${randomUUID()}`)).status()).toBe(
      403,
    );
    await ctx.dispose();
    // A foreign facility id in the URL falls back to the user's own facility.
    const other = randomUUID();
    const page = await as(browser, "dlh");
    await page.goto(`/app/ringkasan?tps=${other}`);
    await expect(page.getByTestId("kpi-ratio")).toBeVisible();
    // Data on the page is the DLH's own facility (the URL itself is echoed by
    // Next.js, so check what the page links to, not the raw HTML).
    const csv = page.locator('a[href^="/api/laporan?"]').first();
    await expect(csv).toHaveAttribute(
      "href",
      new RegExp(`tps=${await pilotFacilityId()}`),
    );
    expect(await csv.getAttribute("href")).not.toContain(other);
    await page.context().close();
  });

  test("#19 attachment ids outside the user's facilities are not served", async () => {
    const ctx = await api("tests/e2e/.auth/dlh.json");
    const res = await ctx.get(`/api/lampiran/${randomUUID()}`);
    expect([403, 404]).toContain(res.status());
    await ctx.dispose();
  });
});

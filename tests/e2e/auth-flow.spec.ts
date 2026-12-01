import { type Browser, expect, type Page, test } from "@playwright/test";

// PRD FK01: role-based landing, sign-in errors, `next` return, logout.
// Sign-in is rate limited (5/min) and auth.setup.ts already signs in four
// times, so this file signs in for real only once and waits out a 429.

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3123";

async function as(browser: Browser, who: string) {
  const context = await browser.newContext({
    baseURL: BASE,
    storageState:
      who === "anon"
        ? { cookies: [], origins: [] }
        : `tests/e2e/.auth/${who}.json`,
  });
  return context.newPage();
}

test("/app sends each role to its home", async ({ browser }) => {
  for (const [who, home] of [
    ["petugas", /\/app\/catat$/],
    ["pj", /\/app\/ringkasan$/],
    ["dlh", /\/app\/ringkasan$/],
    ["admin", /\/app\/admin\/pengguna$/],
  ] as const) {
    const page = await as(browser, who);
    await page.goto("/app");
    await expect(page, who).toHaveURL(home);
    await page.context().close();
  }
});

async function submit(page: Page, username: string, password: string) {
  await page.fill("#username", username);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
}

test("wrong password, then sign in, return to `next`, and log out", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const page = await as(browser, "anon");

  // An anonymous visit to a page remembers where to come back to.
  await page.goto("/app/konfirmasi");
  await expect(page).toHaveURL(/\/masuk\?next=%2Fapp%2Fkonfirmasi/);

  await submit(page, "petugas.demo", "salah-sekali");
  const error = page.getByRole("alert").filter({ hasText: /salah|Terlalu/ });
  await expect(error).toBeVisible();
  if ((await error.textContent())?.includes("Terlalu")) {
    // The setup's sign-ins used up this minute's budget.
    await page.waitForTimeout(61_000);
  }
  await expect(page.locator("#username")).toHaveValue("petugas.demo");

  await submit(page, "petugas.demo", "demo12345");
  let landed = await page
    .waitForURL("**/app/konfirmasi", { timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  if (!landed) {
    await page.waitForTimeout(61_000);
    await submit(page, "petugas.demo", "demo12345");
    await page.waitForURL("**/app/konfirmasi");
    landed = true;
  }
  expect(landed).toBe(true);

  // Log out: back to the sign-in page, and /app is closed again.
  await page
    .getByRole("button", { name: "Keluar" })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(/\/masuk/);
  await page.goto("/app/catat");
  await expect(page).toHaveURL(/\/masuk\?next=%2Fapp%2Fcatat/);
  const session = await page.request.get("/api/sesi");
  expect(session.status()).toBe(401);
  await page.context().close();
});

test("an open redirect in `next` is ignored", async ({ browser }) => {
  const page = await as(browser, "petugas");
  // Already signed in: /masuk forwards, and must never leave the site.
  await page.goto("/masuk?next=//evil.example.com");
  await expect(page).toHaveURL(new RegExp(`^${BASE}/`));
  await page.context().close();
});

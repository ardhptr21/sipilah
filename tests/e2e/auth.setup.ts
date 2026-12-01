import { expect, test as setup } from "@playwright/test";

// One sign-in per run; specs reuse the saved session cookie.
setup("sign in as petugas.demo", async ({ page }) => {
  await page.goto("/masuk");
  await page.fill("#username", "petugas.demo");
  await page.fill("#password", "demo12345");
  await page.click("button[type=submit]");
  await page.waitForURL("**/app/catat");
  await expect(page.getByText("Petugas Demo").first()).toBeVisible();
  await page.context().storageState({ path: "tests/e2e/.auth/petugas.json" });
});

setup("sign in as pj.demo", async ({ page }) => {
  await page.goto("/masuk");
  await page.fill("#username", "pj.demo");
  await page.fill("#password", "demo12345");
  await page.click("button[type=submit]");
  await page.waitForURL("**/app/ringkasan");
  await page.context().storageState({ path: "tests/e2e/.auth/pj.json" });
});

setup("sign in as dlh.demo", async ({ page }) => {
  await page.goto("/masuk");
  await page.fill("#username", "dlh.demo");
  await page.fill("#password", "demo12345");
  await page.click("button[type=submit]");
  await page.waitForURL("**/app/ringkasan");
  await page.context().storageState({ path: "tests/e2e/.auth/dlh.json" });
});

setup("sign in as admin", async ({ page }) => {
  try {
    process.loadEnvFile(".env");
  } catch {}
  await page.goto("/masuk");
  await page.fill("#username", process.env.SEED_ADMIN_USERNAME || "admin");
  await page.fill("#password", process.env.SEED_ADMIN_PASSWORD || "admin12345");
  await page.click("button[type=submit]");
  await page.waitForURL("**/app/**");
  await page.context().storageState({ path: "tests/e2e/.auth/admin.json" });
});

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

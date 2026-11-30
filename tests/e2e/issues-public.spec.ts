import { type Browser, expect, type Page, test } from "@playwright/test";

// PRD FK07 (issue flow, "no selesai without action + date") and FK11 (public
// pages load without login and show no individual records).

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3123";
const pill = (page: Page) =>
  page.getByTestId("sync-pill").filter({ visible: true });

async function asPj(browser: Browser) {
  const context = await browser.newContext({
    baseURL: BASE,
    storageState: "tests/e2e/.auth/pj.json",
  });
  return context.newPage();
}

test("issue: petugas reports, PJ verifies, handles and closes", async ({
  page,
  browser,
}) => {
  const impact = `Timbangan loncat-loncat ${Date.now()}`;
  await page.goto("/app/catat/kendala");
  await page.getByTestId("issue-type-option").nth(1).click();
  await page.getByText("Tinggi", { exact: true }).click();
  await page.fill("#impact", impact);
  await page.getByRole("button", { name: "Laporkan kendala" }).click();
  await expect(page.getByText("Kendala tersimpan di perangkat")).toBeVisible();
  await expect(pill(page)).toHaveAttribute("data-pending", "0", {
    timeout: 60_000,
  });

  const pj = await asPj(browser);
  await pj.goto("/app/kendala");
  await pj.getByTestId("issue-card").filter({ hasText: impact }).click();
  await pj.waitForURL(/\/app\/kendala\/[0-9a-f-]{36}$/);
  const status = pj.getByRole("article").getByTestId("issue-status");
  await expect(status).toHaveText(/Dilaporkan/i);

  // Verify: PIC is required.
  await pj.getByRole("button", { name: /Tandai diverifikasi/ }).click();
  await expect(pj.getByTestId("issue-error")).toContainText("PIC");
  await pj.selectOption("#issue-pic", { index: 1 });
  await pj.getByRole("button", { name: /Tandai diverifikasi/ }).click();
  await expect(status).toHaveText(/Diverifikasi/i);

  await pj.fill("#issue-note", "teknisi dihubungi");
  await pj.getByRole("button", { name: /Tandai ditangani/ }).click();
  await expect(status).toHaveText(/Ditangani/i);

  // Close: refused without an action.
  await pj.getByRole("button", { name: /Tandai selesai/ }).click();
  await expect(pj.getByTestId("issue-error")).toContainText("tindakan");
  await pj.fill("#issue-action", "Timbangan dikalibrasi ulang");
  await pj.getByRole("button", { name: /Tandai selesai/ }).click();
  await expect(status).toHaveText(/Selesai/i);
  await expect(pj.getByTestId("issue-timeline")).toContainText(
    "Timbangan dikalibrasi ulang",
  );
  await expect(
    pj.getByText("Kendala selesai. Riwayat tersimpan."),
  ).toBeVisible();
  await pj.context().close();
});

test("public pages work without login and show aggregates only", async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: BASE,
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();

  await page.goto("/panduan");
  await page
    .getByRole("link", { name: /Organik/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/panduan\/organik$/);
  await expect(
    page.getByRole("heading", { name: "Masuk ke sini" }),
  ).toBeVisible();

  await page.goto("/jadwal");
  await expect(page.getByTestId("schedule-area").first()).toBeVisible();

  await page.goto("/hasil");
  const facility = page.getByTestId("hasil-facility").first();
  await expect(facility).toBeVisible();
  await expect(facility).toContainText("Rasio residu");
  // No personal data: no staff names on the public page.
  await expect(page.getByText("Petugas Demo")).toHaveCount(0);

  const og = await context.request.get("/hasil/opengraph-image");
  expect(og.status()).toBe(200);
  expect(og.headers()["content-type"]).toContain("image/png");
  await context.close();
});

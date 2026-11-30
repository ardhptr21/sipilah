import { type Browser, expect, type Page, test } from "@playwright/test";

// PRD FK09 + FK06 + FK08: petugas records → PJ validates / rejects / approves a
// correction → validated numbers reach the dashboard, the mass balance and CSV.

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

/** Records an intake as petugas; returns the net kg text as shown in lists. */
async function recordIntake(page: Page) {
  const whole = 300 + Math.floor(Math.random() * 600);
  const cents = String(Math.floor(Math.random() * 100)).padStart(2, "0");
  const kg = `${whole},${cents}`;
  await page.goto("/app/catat/terima");
  await page.getByTestId("category-option").first().click();
  await page.selectOption("#area", { index: 1 });
  await page.fill("#gross", kg);
  await page.fill("#tare", "0");
  await page.getByRole("button", { name: /^Simpan$/ }).click();
  await expect(page.getByText("Tersimpan di perangkat").first()).toBeVisible();
  await expect(pill(page)).toHaveAttribute("data-pending", "0", {
    timeout: 60_000,
  });
  return kg;
}

const kgNumber = (text: string) =>
  Number(text.replace(/[^\d,]/g, "").replace(",", "."));

test("PJ validates a record and it reaches the dashboard and CSV", async ({
  page,
  browser,
}) => {
  const kg = await recordIntake(page);
  const pj = await asPj(browser);

  await pj.goto("/app/ringkasan");
  const before = kgNumber(
    await pj.getByTestId("kpi-masuk").locator("p").nth(1).innerText(),
  );

  await pj.goto("/app/validasi?jenis=intake&status=menunggu_validasi");
  const item = pj
    .getByTestId("validation-item")
    .filter({ hasText: `${kg} kg` });
  await expect(item).toHaveCount(1);
  await item.getByRole("checkbox").check();
  await pj.getByRole("button", { name: /Validasi 1 terpilih/ }).click();
  await expect(pj.getByText(/1 catatan divalidasi/)).toBeVisible();
  await expect(item).toHaveCount(0);

  await pj.goto("/app/validasi?jenis=intake&status=tervalidasi");
  await expect(
    pj.getByTestId("validation-item").filter({ hasText: `${kg} kg` }),
  ).toHaveCount(1);

  await pj.goto("/app/ringkasan");
  const after = kgNumber(
    await pj.getByTestId("kpi-masuk").locator("p").nth(1).innerText(),
  );
  expect(Math.round((after - before) * 100)).toBe(
    Math.round(kgNumber(kg) * 100),
  );

  // CSV of the same period includes it.
  const href = await pj
    .getByRole("link", { name: "Unduh CSV" })
    .getAttribute("href");
  const csv = await pj.request.get(href as string);
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const body = await csv.text();
  expect(body.split("\r\n")[0]).toContain("jenis;waktu_wib;berat_kg");
  expect(body).toContain(kg);
  await pj.context().close();
});

test("PJ rejects with a reason; the petugas sees it", async ({
  page,
  browser,
}) => {
  const kg = await recordIntake(page);
  const pj = await asPj(browser);
  await pj.goto("/app/validasi?jenis=intake");
  const item = pj
    .getByTestId("validation-item")
    .filter({ hasText: `${kg} kg` });
  await item.getByRole("button", { name: "Tolak" }).click();
  const dialog = pj.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Tolak" })).toBeDisabled();
  await dialog.getByLabel("Alasan").fill("timbangan belum dikalibrasi");
  await dialog.getByRole("button", { name: "Tolak" }).click();
  await expect(pj.getByText(/1 catatan ditolak/)).toBeVisible();
  await pj.context().close();

  await page.goto("/app/catatan");
  const mine = page.getByTestId("my-record").filter({ hasText: `${kg} kg` });
  await expect(mine.getByTestId("validation-status")).toHaveText(/Ditolak/i);
  await expect(mine).toContainText("timbangan belum dikalibrasi");
});

test("correction: petugas proposes, PJ approves, new version", async ({
  page,
  browser,
}) => {
  const kg = await recordIntake(page);
  await page.goto("/app/catatan");
  const mine = page.getByTestId("my-record").filter({ hasText: `${kg} kg` });
  await mine.getByRole("button", { name: "Ajukan koreksi" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Berat kotor (kg)").fill("123,45");
  await dialog.getByLabel("Alasan koreksi").fill("salah baca timbangan");
  await dialog.getByRole("button", { name: "Kirim koreksi" }).click();
  await expect(page.getByText(/Koreksi diajukan/)).toBeVisible();
  await expect(
    page.getByTestId("my-record").filter({ hasText: `${kg} kg` }),
  ).toContainText("Koreksi menunggu");

  const pj = await asPj(browser);
  await pj.goto("/app/validasi");
  const request = pj
    .getByTestId("correction-item")
    .filter({ hasText: `${kg} kg` });
  await expect(request).toContainText("123,45 kg");
  await request.getByRole("button", { name: "Setujui" }).click();
  await expect(pj.getByText(/Koreksi disetujui/)).toBeVisible();
  await pj.context().close();

  await page.goto("/app/catatan");
  await expect(page.getByTestId("my-correction").first()).toContainText(
    "Disetujui",
  );
  const updated = page
    .getByTestId("my-record")
    .filter({ hasText: "123,45 kg" })
    .first();
  await expect(updated).toContainText("v2");
  await expect(updated.getByTestId("validation-status")).toHaveText(
    /Tervalidasi/i,
  );
});

test("mass balance page answers, and petugas cannot open validation", async ({
  page,
  browser,
}) => {
  const pj = await asPj(browser);
  await pj.goto("/app/neraca");
  await expect(
    pj.getByTestId("balance-missing").or(pj.getByTestId("balance-result")),
  ).toBeVisible();
  await pj.getByRole("link", { name: "Bulanan" }).click();
  await expect(pj.getByTestId("period-label")).toHaveText(/\d{4}$/);
  await pj.context().close();

  // Streaming pages render the 403 boundary in the body (status may be 200).
  await page.goto("/app/validasi");
  await expect(
    page.getByRole("heading", { name: "Akses ditolak" }),
  ).toBeVisible();
  const csv = await page.request.get(
    "/api/laporan?tps=01900000-0000-7000-8000-000000000000",
  );
  expect(csv.status()).toBe(403);
});

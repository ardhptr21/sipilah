import { type Browser, expect, type Page, test } from "@playwright/test";

// Usability features: undo after saving, repeat last load, today panel,
// notification bell, record detail, printable report, guide search, impact on
// /hasil and QR posters.

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3123";
const pill = (page: Page) =>
  page.getByTestId("sync-pill").filter({ visible: true });

async function as(browser: Browser, who: "pj" | "anon") {
  const context = await browser.newContext({
    baseURL: BASE,
    storageState:
      who === "anon"
        ? { cookies: [], origins: [] }
        : `tests/e2e/.auth/${who}.json`,
  });
  return context.newPage();
}

async function outboxCount(page: Page) {
  return page.evaluate(async () => {
    const open = indexedDB.open("sipilah");
    const db: IDBDatabase = await new Promise((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    return new Promise<number>((resolve) => {
      const req = db.transaction("outbox").objectStore("outbox").count();
      req.onsuccess = () => resolve(req.result);
    });
  });
}

test("petugas: undo a save, repeat the last load, see today's panel", async ({
  page,
}) => {
  await page.goto("/app/catat/terima");
  await expect(page.getByTestId("category-option").first()).toBeVisible();
  await expect(pill(page)).toHaveAttribute("data-pending", "0", {
    timeout: 60_000,
  });
  const before = await outboxCount(page);

  // Save, then take it back within the undo window: nothing is sent.
  await page.getByTestId("category-option").nth(1).click();
  await page.selectOption("#area", { index: 1 });
  await page.fill("#gross", "4,44");
  await page.getByRole("button", { name: /^Simpan$/ }).click();
  await page.getByRole("button", { name: "Batalkan" }).click();
  await expect(
    page.getByText("Dibatalkan. Catatan tidak jadi dikirim."),
  ).toBeVisible();
  expect(await outboxCount(page)).toBe(before);

  // Save for real; the next load can repeat it with one tap.
  await page.getByTestId("category-option").nth(2).click();
  await page.selectOption("#area", { index: 1 });
  await page.fill("#gross", "5,55");
  await page.getByRole("button", { name: /^Simpan$/ }).click();
  await expect(page.locator("#gross")).toHaveValue("");
  await page.getByTestId("repeat-last").click();
  await expect(
    page.getByTestId("category-option").nth(2).locator("input"),
  ).toBeChecked();
  await expect(page.locator("#gross")).toBeFocused();
  await expect(pill(page)).toHaveAttribute("data-pending", "0", {
    timeout: 60_000,
  });

  await page.goto("/app/catat");
  const panel = page.getByTestId("today-panel");
  await expect(panel).toContainText("Diterima hari ini");
  await expect(panel).toContainText("5,55 kg");
});

test("PJ: bell, record detail with history, printable report", async ({
  browser,
}) => {
  const page = await as(browser, "pj");
  await page.goto("/app/ringkasan");
  const bell = page.getByTestId("notification-bell").filter({ visible: true });
  await bell.click();
  await expect(page.getByRole("menu")).toContainText(
    /menunggu validasi|Semua beres|kendala|koreksi/,
  );
  await page.keyboard.press("Escape");

  await page.goto("/app/validasi");
  await page.getByRole("link", { name: "Rincian" }).first().click();
  await page.waitForURL(/\/app\/catatan\/[a-z_]+\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("record-history")).toContainText("Dibuat");

  await page.goto("/app/laporan");
  const report = page.getByTestId("report");
  await expect(report).toContainText("Laporan bulanan TPS 3R");
  await expect(report).toContainText("Ringkasan aliran");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("complementary")).toBeHidden();
  await expect(report).toBeVisible();
  await page.context().close();
});

test("public: guide search, impact on /hasil, QR posters", async ({
  browser,
}) => {
  const page = await as(browser, "anon");
  await page.goto("/panduan");
  await page.fill("#guide-search", "popok");
  const hits = page.getByTestId("guide-hits");
  await expect(hits).toContainText("Popok");
  await expect(hits).toContainText(/Masuk ke Residu|Bukan Organik/);

  await page.goto("/hasil");
  await expect(page.getByTestId("hasil-impact").first()).toContainText(
    "Tidak berakhir di TPA",
  );

  await page.goto("/jadwal/poster");
  const poster = page.getByTestId("poster").first();
  await expect(poster).toContainText("Jadwal ambil sampah");
  await expect(poster.locator("svg").first()).toBeVisible();
  // QR opens /jadwal on this poster's TPS 3R, scrolled to the area.
  await expect(poster).toContainText(/\/jadwal\?tps=[0-9a-f-]+#/);
  await page.context().close();
});

import { type Browser, expect, test } from "@playwright/test";

// PRD FK12 (closures, facilities) and FK09 (/app/audit viewer).

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3123";

async function as(browser: Browser, who: "pj" | "admin" | "petugas") {
  const context = await browser.newContext({
    baseURL: BASE,
    storageState: `tests/e2e/.auth/${who}.json`,
  });
  return context.newPage();
}

/** Today in WIB as YYYY-MM-DD, and as the master list shows it. */
function todayWib() {
  const iso = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const label = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
  return { iso, label };
}

test("PJ declares a closure; operating days drop; the audit shows it", async ({
  browser,
}) => {
  const page = await as(browser, "pj");
  const { iso, label } = todayWib();
  const reason = `Uji e2e ${Date.now()}`;

  await page.goto("/app/ringkasan");
  const days = page.getByText(/hari kalender/);
  await expect(days).toContainText("tanpa hari tutup");

  await page.goto("/app/master?tab=libur");
  await page.fill("#closure-date", iso);
  await page.fill("#closure-reason", reason);
  await page.getByRole("button", { name: "Tambah" }).click();
  await expect(page.getByText(`Hari tutup ${iso} dicatat.`)).toBeVisible();

  await page.goto("/app/ringkasan");
  await expect(page.getByText(/hari kalender/)).toContainText("1 hari tutup");

  await page.goto("/app/audit?jenis=master_closure");
  const row = page.getByTestId("audit-row").first();
  await expect(row).toContainText("Dibuat");
  await expect(row).toContainText("Hari tutup");
  await row.getByText(/isian/).click();
  await expect(row).toContainText(reason);

  // Clean up: delete the closure (nothing uses it), with confirmation.
  await page.goto("/app/master?tab=libur");
  await page.getByRole("button", { name: `Hapus ${label}` }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Hapus", exact: true })
    .click();
  await expect(page.getByText("Dihapus.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Hapus ${label}` }),
  ).toHaveCount(0);
  await page.goto("/app/ringkasan");
  await expect(page.getByText(/hari kalender/)).toContainText(
    "tanpa hari tutup",
  );
  await page.context().close();
});

test("admin adds, edits, deactivates and deletes a facility; others are refused", async ({
  browser,
}) => {
  const code = `E2E-${Date.now().toString(36).toUpperCase()}`;
  const page = await as(browser, "admin");
  await page.goto("/app/admin/fasilitas");
  await page.fill("#new-facility-code", code);
  await page.fill("#new-facility-name", "TPS 3R Uji");
  await page.getByRole("button", { name: "Tambah TPS 3R" }).click();
  await expect(page.getByText("TPS 3R Uji ditambahkan.")).toBeVisible();

  const card = page.getByTestId("facility-card").filter({ hasText: code });
  await card.getByText("Ubah data").click();
  await card.getByLabel("Nama").fill("TPS 3R Uji Ubah");
  await card.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Perubahan disimpan.")).toBeVisible();
  await expect(card.getByRole("heading")).toHaveText("TPS 3R Uji Ubah");

  await card.getByRole("button", { name: "Nonaktifkan" }).click();
  await expect(page.getByText("TPS 3R dinonaktifkan.")).toBeVisible();
  await expect(card.getByRole("button", { name: "Aktifkan" })).toBeVisible();

  // An unused facility can be deleted for good; nothing is left behind.
  await card.getByRole("button", { name: "Hapus" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Hapus", exact: true })
    .click();
  await expect(page.getByText("TPS 3R dihapus.")).toBeVisible();
  await expect(card).toHaveCount(0);

  // The pilot facility has members and records: deleting it is refused.
  const pilot = page
    .getByTestId("facility-card")
    .filter({ hasText: "TPS3R-PILOT" });
  await pilot.getByRole("button", { name: "Hapus" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Hapus", exact: true })
    .click();
  await expect(page.getByText(/Tidak bisa dihapus/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pilot).toHaveCount(1);

  await page.goto("/app/audit?jenis=facility");
  const rows = page.getByTestId("audit-row");
  await expect(rows.nth(0)).toContainText("Dihapus permanen");
  await expect(rows.nth(1)).toContainText("Dinonaktifkan");
  await expect(rows.nth(2)).toContainText("Diubah");
  await expect(rows.nth(3)).toContainText("Dibuat");
  await page.context().close();

  for (const who of ["pj", "petugas"] as const) {
    const other = await as(browser, who);
    await other.goto("/app/admin/fasilitas");
    await expect(
      other.getByRole("heading", { name: "Akses ditolak" }),
    ).toBeVisible();
    await other.context().close();
  }
});

test("petugas cannot open the audit viewer", async ({ browser }) => {
  const page = await as(browser, "petugas");
  await page.goto("/app/audit");
  await expect(
    page.getByRole("heading", { name: "Akses ditolak" }),
  ).toBeVisible();
  await page.context().close();
});

import { expect, type Page, test } from "@playwright/test";

// Gate M01: the whole material flow after intake. Batch start + finish offline,
// distribution, recipient confirmation, stock count and a standalone loss.

const pill = (page: Page) =>
  page.getByTestId("sync-pill").filter({ visible: true });

async function waitSynced(page: Page) {
  await expect(pill(page)).toHaveAttribute("data-pending", "0", {
    timeout: 60_000,
  });
  await expect(pill(page)).toHaveAttribute("data-review", "0");
}

test("batch started and finished offline syncs in order", async ({
  page,
  context,
}) => {
  await page.goto("/app/catat/olah");
  const startButton = page.getByRole("button", { name: "Mulai batch baru" });
  await expect(startButton).toBeVisible();
  await waitSynced(page);
  const before = await page.getByTestId("open-batch").count();

  await context.setOffline(true);
  await startButton.click();
  await page.getByTestId("process-option").first().click();
  await page.getByTestId("input-select").first().selectOption({ index: 1 });
  await page.fill("#input-kg-0", "100");
  await page.getByRole("button", { name: "Mulai batch", exact: true }).click();
  await expect(page.getByTestId("open-batch")).toHaveCount(before + 1);

  await page
    .getByTestId("open-batch")
    .last()
    .getByRole("button", { name: "Selesaikan" })
    .click();
  await page.getByTestId("product-select").first().selectOption({ index: 1 });
  await page.fill("#product-kg-0", "40");
  await page.fill("#residue-kg", "10");
  await page.fill("#loss-kg", "50");
  await page.fill("#loss-reason", "susut kadar air");
  await expect(page.getByTestId("batch-remaining")).toContainText("0,00");
  await page.getByRole("button", { name: "Selesaikan batch" }).click();
  await expect(page.getByTestId("open-batch")).toHaveCount(before);
  await expect(pill(page)).toHaveAttribute("data-pending", "2");

  await context.setOffline(false);
  await waitSynced(page);
});

test("distribution, then the recipient confirms it", async ({ page }) => {
  await page.goto("/app/catat/salur");
  await page.getByTestId("product-option").first().click();
  await page.getByTestId("recipient-option").first().click();
  const kg = `${(Date.now() % 90) + 10},25`;
  await page.fill("#weight", kg);
  await page.getByRole("button", { name: /^Simpan$/ }).click();
  await expect(page.getByText("Tersimpan di perangkat").first()).toBeVisible();
  await waitSynced(page);

  await page.goto("/app/konfirmasi");
  const card = page
    .getByTestId("pending-delivery")
    .filter({ hasText: `${kg} kg` })
    .first();
  await expect(card).toBeVisible();
  await card.getByLabel("Berat diterima (kg)").fill(kg);
  await card.getByRole("button", { name: "Diterima" }).click();
  await expect(page.getByText("Dicatat diterima.")).toBeVisible();
});

test("stock count and standalone loss", async ({ page }) => {
  await page.goto("/app/catat/stok-opname");
  await page.fill("#stock-bahan-0", "12,5");
  await page.fill("#stock-residu-0", "3");
  await expect(page.getByText("Total stok:")).toContainText("15,50 kg");
  await page.getByRole("button", { name: "Simpan stok opname" }).click();
  await expect(page.getByText("Stok opname tersimpan").first()).toBeVisible();

  await page.goto("/app/catat/susut");
  await page.getByRole("button", { name: /^Simpan susut$/ }).click();
  await expect(page.getByText("Isi berat susut.")).toBeVisible();
  await page.fill("#weight", "1,5");
  await page.getByRole("button", { name: "Tumpah saat dipindah" }).click();
  await page.getByRole("button", { name: /^Simpan susut$/ }).click();
  await expect(page.getByText("Susut tersimpan").first()).toBeVisible();
  await waitSynced(page);
});

import { expect, type Page, test } from "@playwright/test";

// PRD FK05 + FK10: a residue shipment recorded with no connection reaches the
// server once after reconnecting, through the same outbox as intakes.

const pill = (page: Page) =>
  page.getByTestId("sync-pill").filter({ visible: true });

test("offline residue: save without signal, sync on reconnect", async ({
  page,
  context,
}) => {
  await page.goto("/app/catat/residu");
  await expect(page.getByTestId("destination-option").first()).toBeVisible();
  // The default destination is the facility's TPA.
  await expect(
    page
      .getByTestId("destination-option")
      .filter({ has: page.locator("input:checked") }),
  ).toContainText("TPA");
  await expect(pill(page)).toHaveAttribute("data-pending", "0");

  await context.setOffline(true);
  await expect(pill(page)).toContainText("Offline");

  // Required fields are enforced on the device.
  await page.fill("#staff", "");
  await page.getByRole("button", { name: /^Simpan$/ }).click();
  await expect(page.getByText("Isi berat residu.")).toBeVisible();
  await expect(page.getByText("Isi nama petugas pengangkut.")).toBeVisible();

  const kg = `3${String(Date.now() % 100).padStart(2, "0")},5`;
  await page.fill("#weight", kg);
  await page.fill("#staff", "Petugas Uji");
  await page.fill("#vehicle", "h 1234 ab");
  await expect(page.locator("#vehicle")).toHaveValue("H 1234 AB");
  await page.getByRole("button", { name: /^Simpan$/ }).click();
  await expect(page.getByText("Tersimpan di perangkat").first()).toBeVisible();
  await expect(page.locator("#weight")).toHaveValue("");
  // Crew and vehicle stay filled for the next trip.
  await expect(page.locator("#staff")).toHaveValue("Petugas Uji");
  await expect(pill(page)).toHaveAttribute("data-pending", "1");

  await context.setOffline(false);
  await expect(pill(page)).toHaveAttribute("data-pending", "0", {
    timeout: 60_000,
  });
  await expect(pill(page)).toHaveAttribute("data-review", "0");

  await page.goto("/app/antrean");
  await expect(
    page.getByTestId("queue-item").filter({ hasText: "Residu ke TPA" }).first(),
  ).toHaveAttribute("data-status", "synced");
});

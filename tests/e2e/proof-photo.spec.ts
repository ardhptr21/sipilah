import { expect, type Page, test } from "@playwright/test";

// PRD §11.4: proof photos go device → IndexedDB → /api/lampiran → RustFS, after
// the parent record syncs; proof can also be added later from Konfirmasi.

const pill = (page: Page) =>
  page.getByTestId("sync-pill").filter({ visible: true });

/** A real, decodable JPEG made in the browser (camera stand-in). */
async function makePhoto(page: Page) {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = 1200;
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    ctx.fillStyle = "#22c55e";
    ctx.fillRect(0, 0, 1600, 1200);
    ctx.fillStyle = "#0b0b0b";
    ctx.font = "120px sans-serif";
    ctx.fillText(`bukti ${Date.now()}`, 100, 600);
    const blob: Blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b as Blob), "image/jpeg", 0.95),
    );
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary);
  });
  return {
    name: "bukti.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from(base64, "base64"),
  };
}

test("distribution with a photo: uploaded after sync, viewable", async ({
  page,
}) => {
  await page.goto("/app/catat/salur");
  await page.getByTestId("product-option").first().click();
  await page.getByTestId("recipient-option").first().click();
  const kg = `${(Date.now() % 80) + 110},75`;
  await page.fill("#weight", kg);
  await page.getByTestId("photo-input").setInputFiles(await makePhoto(page));
  await expect(page.getByAltText("Pratinjau foto bukti")).toBeVisible();
  // The form preview zooms in a modal too.
  await page.getByRole("button", { name: "Perbesar foto" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: /^Simpan$/ }).click();
  await expect(page.getByText("Tersimpan di perangkat").first()).toBeVisible();
  // Pending counts photos too: 0 means the record synced and the photo uploaded.
  await expect(pill(page)).toHaveAttribute("data-pending", "0", {
    timeout: 60_000,
  });
  await expect(pill(page)).toHaveAttribute("data-review", "0");

  await page.goto("/app/konfirmasi");
  const card = page
    .getByTestId("pending-delivery")
    .filter({ hasText: `${kg} kg` })
    .first();
  await expect(card.getByTestId("proof-status")).toHaveText(/Bukti lengkap/i);
  // Opens in a modal on the same page (no new tab).
  const pagesBefore = page.context().pages().length;
  const photoResponse = page.waitForResponse((r) =>
    r.url().includes("/api/lampiran/"),
  );
  await card.getByRole("button", { name: /Lihat bukti/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const res = await photoResponse;
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/image\/(webp|jpeg)/);
  expect(res.headers()["cache-control"]).toContain("no-store");
  await expect
    .poll(() =>
      dialog
        .getByTestId("proof-photo")
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  expect(page.context().pages().length).toBe(pagesBefore);
  await dialog.getByRole("button", { name: "Tutup" }).click();
  await expect(dialog).toBeHidden();
});

test("proof uploaded later from Konfirmasi", async ({ page }) => {
  await page.goto("/app/catat/residu");
  await expect(page.getByTestId("destination-option").first()).toBeVisible();
  const kg = `${(Date.now() % 80) + 210},25`;
  await page.fill("#weight", kg);
  await page.fill("#staff", "Petugas Uji");
  await page.getByRole("button", { name: /^Simpan$/ }).click();
  await expect(page.getByText("Tersimpan di perangkat").first()).toBeVisible();
  await expect(pill(page)).toHaveAttribute("data-pending", "0", {
    timeout: 60_000,
  });

  await page.goto("/app/konfirmasi");
  const card = page
    .getByTestId("pending-delivery")
    .filter({ hasText: `${kg} kg` })
    .first();
  await expect(card.getByTestId("proof-status")).toHaveText(/belum lengkap/i);
  const input = card.getByTestId("proof-upload-input");
  await expect(input).toBeEnabled(); // enabled only after hydration
  await input.setInputFiles(await makePhoto(page));
  await expect(card.getByText("Bukti terunggah")).toBeVisible({
    timeout: 30_000,
  });
  await page.reload();
  await expect(
    page
      .getByTestId("pending-delivery")
      .filter({ hasText: `${kg} kg` })
      .first()
      .getByTestId("proof-status"),
  ).toHaveText(/Bukti lengkap/i);
});

test("anonymous users cannot read or write attachments", async ({
  playwright,
}) => {
  // Fresh request context: no cookies from the signed-in storage state.
  const context = await playwright.request.newContext({
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3123",
    // Project `use.storageState` would otherwise sign this context in too.
    storageState: { cookies: [], origins: [] },
  });
  const read = await context.get(
    "/api/lampiran/01900000-0000-7000-8000-000000000000",
  );
  expect(read.status()).toBe(401);
  const write = await context.post("/api/lampiran", {
    multipart: { attachmentId: "x" },
  });
  expect(write.status()).toBe(401);
  await context.dispose();
});

import { expect, type Page, test } from "@playwright/test";

// PRD FK10 / NFK05 / gate M05: record intakes with no connection, reload while
// offline, reconnect, and verify every record reaches the server exactly once.

async function recordIntake(page: Page, grossKg: string, categoryIndex = 0) {
  await page.getByTestId("category-option").nth(categoryIndex).click();
  await page.selectOption("#area", { index: 1 });
  await page.fill("#gross", grossKg);
  await page.getByRole("button", { name: /^Simpan$/ }).click();
  await expect(page.getByText("Tersimpan di perangkat").first()).toBeVisible();
  // Form resets for the next load.
  await expect(page.locator("#gross")).toHaveValue("");
}

// Two pills exist (sidebar + mobile top bar); only one is visible per viewport.
const pill = (page: Page) =>
  page.getByTestId("sync-pill").filter({ visible: true });

test("offline intake: save, reload offline, sync once on reconnect", async ({
  page,
  context,
}) => {
  // Session comes from auth.setup.ts (storageState).
  // Online first visit: installs the service worker, caches the page and master data.
  await page.goto("/app/catat/terima");
  await expect(page.getByTestId("category-option").first()).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Reload once so the page is controlled by the SW and stored in its cache.
  await page.reload();
  await expect(page.getByTestId("category-option").first()).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
  const startPending = Number(await pill(page).getAttribute("data-pending"));
  expect(startPending).toBe(0);

  // ── Offline ─────────────────────────────────────────────────────────
  await context.setOffline(true);
  await expect(pill(page)).toContainText("Offline");

  const stamp = String(Date.now() % 1000);
  await recordIntake(page, `12,${stamp.padStart(2, "0").slice(0, 2)}`, 0);
  await recordIntake(page, "7,5", 1);
  await recordIntake(page, "3", 2);
  await expect(pill(page)).toHaveAttribute("data-pending", "3");

  // Reload with no network: page comes from the SW cache, data from IndexedDB.
  await page.reload();
  await expect(page.getByTestId("category-option").first()).toBeVisible();
  await expect(pill(page)).toHaveAttribute("data-pending", "3");
  await recordIntake(page, "21,25", 0);
  await expect(pill(page)).toHaveAttribute("data-pending", "4");

  // Logout must be blocked while records are unsent.
  await page
    .getByRole("button", { name: "Keluar" })
    .filter({ visible: true })
    .click();
  await expect(page.getByText(/belum terkirim/).first()).toBeVisible();
  await expect(page).toHaveURL(/\/app\/catat\/terima/);

  // ── Reconnect ───────────────────────────────────────────────────────
  await context.setOffline(false);
  await expect(pill(page)).toHaveAttribute("data-pending", "0", {
    timeout: 60_000,
  });
  await expect(pill(page)).toHaveAttribute("data-review", "0");

  // Every op is synced and the server knows each record exactly once.
  const outcome = await page.evaluate(async () => {
    const open = indexedDB.open("sipilah");
    const db: IDBDatabase = await new Promise((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const items: {
      opId: string;
      entityId: string;
      status: string;
      payload: unknown;
    }[] = await new Promise((resolve) => {
      const req = db.transaction("outbox").objectStore("outbox").getAll();
      req.onsuccess = () => resolve(req.result);
    });
    const mine = items.slice(-4);
    const pull = await fetch("/api/sync/pull").then((r) => r.json());
    const serverIds = new Set(
      (pull.records as { id: string }[]).map((r) => r.id),
    );

    // Replay the same 4 ops (e.g. a response lost on a flaky network).
    const deviceReq = db
      .transaction("meta")
      .objectStore("meta")
      .get("deviceId");
    const deviceId: string = await new Promise((resolve) => {
      deviceReq.onsuccess = () => resolve(deviceReq.result.value);
    });
    const replay = await fetch("/api/sync/push", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        deviceId,
        pending: 0,
        ops: mine.map((i) => ({
          opId: i.opId,
          entity: "intake",
          kind: "create",
          payload: i.payload,
          createdAt: new Date().toISOString(),
        })),
      }),
    }).then((r) => r.json());

    return {
      statuses: mine.map((i) => i.status),
      onServer: mine.filter((i) => serverIds.has(i.entityId)).length,
      replayStatuses: (
        replay.results as { status: string; record?: { id: string } }[]
      ).map((r) => r.status),
      replayIdsMatch: (replay.results as { record?: { id: string } }[]).every(
        (r, idx) => r.record?.id === mine[idx].entityId,
      ),
    };
  });

  expect(outcome.statuses).toEqual(["synced", "synced", "synced", "synced"]);
  expect(outcome.onServer).toBe(4);
  expect(outcome.replayStatuses).toEqual([
    "accepted",
    "accepted",
    "accepted",
    "accepted",
  ]);
  expect(outcome.replayIdsMatch).toBe(true);

  // Antrean shows them as sent.
  await page.goto("/app/antrean");
  await expect(page.getByText("Semua catatan sudah terkirim")).toBeVisible();
});

test("intake form validation: tare above gross is blocked", async ({
  page,
}) => {
  await page.goto("/app/catat/terima");
  await page.getByTestId("category-option").first().click();
  await page.selectOption("#area", { index: 1 });
  await page.fill("#gross", "1");
  await page.fill("#tare", "2");
  await page.getByRole("button", { name: /^Simpan$/ }).click();
  await expect(page.getByText(/Tara lebih besar/)).toBeVisible();
});

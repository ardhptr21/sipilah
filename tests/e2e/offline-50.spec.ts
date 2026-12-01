import { type BrowserContext, expect, type Page, test } from "@playwright/test";

// PRD §16.4 NFK05 / gate M05: 50 records with no connection → reload offline →
// reconnect → exactly 50 new server rows, no duplicates. Plus a session that
// expires while offline: records are kept and sync after signing in again.

const pill = (page: Page) =>
  page.getByTestId("sync-pill").filter({ visible: true });

async function recordIntake(page: Page, grossKg: string, categoryIndex = 0) {
  await page.getByTestId("category-option").nth(categoryIndex).click();
  await page.selectOption("#area", { index: 1 });
  await page.fill("#gross", grossKg);
  await page.getByRole("button", { name: /^Simpan$/ }).click();
  await expect(page.locator("#gross")).toHaveValue("");
}

/** Open the intake form online so the service worker controls and caches it. */
async function primeOffline(page: Page) {
  await page.goto("/app/catat/terima");
  await expect(page.getByTestId("category-option").first()).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page.getByTestId("category-option").first()).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
  await expect(pill(page)).toHaveAttribute("data-pending", "0", {
    timeout: 60_000,
  });
}

/** Ids of this user's recent records, as the server reports them. */
async function serverRecordIds(page: Page) {
  return page.evaluate(async () => {
    const pull = await fetch("/api/sync/pull").then((r) => r.json());
    return (pull.records as { id: string }[]).map((r) => r.id);
  });
}

async function outboxIds(page: Page) {
  return page.evaluate(async () => {
    const open = indexedDB.open("sipilah");
    const db: IDBDatabase = await new Promise((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const items: { entityId: string; status: string }[] = await new Promise(
      (resolve) => {
        const req = db.transaction("outbox").objectStore("outbox").getAll();
        req.onsuccess = () => resolve(req.result);
      },
    );
    return items;
  });
}

async function goOffline(page: Page, context: BrowserContext) {
  await context.setOffline(true);
  await expect(pill(page)).toContainText("Offline");
}

test("50 records offline, reload offline, reconnect: 50 rows, 0 duplicates", async ({
  page,
  context,
}) => {
  test.setTimeout(240_000);
  await primeOffline(page);
  const before = new Set(await serverRecordIds(page));
  const outboxBefore = new Set((await outboxIds(page)).map((o) => o.entityId));

  await goOffline(page, context);
  const stamp = Date.now() % 90;
  for (let i = 0; i < 50; i++) {
    // Distinct weights so no record looks like a duplicate of another.
    await recordIntake(
      page,
      `${100 + i},${String(stamp).padStart(2, "0")}`,
      i % 3,
    );
    if (i === 24) {
      // Halfway: reload with no network. Page from the SW, data from IndexedDB.
      await expect(pill(page)).toHaveAttribute("data-pending", "25");
      await page.reload();
      await expect(page.getByTestId("category-option").first()).toBeVisible();
      await expect(pill(page)).toHaveAttribute("data-pending", "25");
    }
  }
  await expect(pill(page)).toHaveAttribute("data-pending", "50");

  await context.setOffline(false);
  await expect(pill(page)).toHaveAttribute("data-pending", "0", {
    timeout: 120_000,
  });
  await expect(pill(page)).toHaveAttribute("data-review", "0");

  const mine = (await outboxIds(page)).filter(
    (o) => !outboxBefore.has(o.entityId),
  );
  expect(mine).toHaveLength(50);
  expect(mine.every((o) => o.status === "synced")).toBe(true);

  const after = await serverRecordIds(page);
  const fresh = after.filter((id) => !before.has(id));
  expect(fresh).toHaveLength(50);
  expect(new Set(fresh).size).toBe(50);
  expect(new Set(mine.map((o) => o.entityId))).toEqual(new Set(fresh));
});

test("session expires while offline: records kept, synced after signing in again", async ({
  page,
  context,
}) => {
  await primeOffline(page);
  const before = new Set(await serverRecordIds(page));
  const session = await context.cookies();

  await goOffline(page, context);
  const stamp = String(Date.now() % 90).padStart(2, "0");
  await recordIntake(page, `61,${stamp}`, 0);
  await recordIntake(page, `62,${stamp}`, 1);
  await expect(pill(page)).toHaveAttribute("data-pending", "2");

  // The session ends while the phone is offline.
  await context.clearCookies();
  await context.setOffline(false);
  await expect(pill(page)).toContainText("Masuk lagi untuk sinkron", {
    timeout: 60_000,
  });
  await expect(pill(page)).toHaveAttribute("data-pending", "2");

  // Signing in again (restoring a valid session) lets the queue drain.
  await context.addCookies(session);
  await page.goto("/app/antrean");
  await page.getByRole("button", { name: "Sinkronkan" }).click();
  await expect(pill(page)).toHaveAttribute("data-pending", "0", {
    timeout: 60_000,
  });
  const fresh = (await serverRecordIds(page)).filter((id) => !before.has(id));
  expect(fresh).toHaveLength(2);
});

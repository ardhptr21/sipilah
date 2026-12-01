import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, test } from "@playwright/test";

// PRD NFK08: automated accessibility checks (WCAG 2.1 A/AA rules in axe) on the
// key pages for every role. Manual checks (gloves, sunlight) stay in the SOP.

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3123";

const PAGES = {
  anon: ["/", "/masuk", "/panduan", "/panduan/organik", "/jadwal", "/hasil"],
  petugas: [
    "/app/catat",
    "/app/catat/terima",
    "/app/catat/residu",
    "/app/catat/salur",
    "/app/catat/olah",
    "/app/catat/kendala",
    "/app/antrean",
    "/app/konfirmasi",
    "/app/catatan",
    "/app/pengaturan",
  ],
  pj: [
    "/app/ringkasan",
    "/app/neraca",
    "/app/validasi",
    "/app/kendala",
    "/app/master",
    "/app/master?tab=libur",
    "/app/audit",
  ],
  admin: ["/app/admin/pengguna", "/app/admin/fasilitas"],
} as const;

async function contextFor(browser: Browser, who: keyof typeof PAGES) {
  return browser.newContext({
    baseURL: BASE,
    storageState:
      who === "anon"
        ? { cookies: [], origins: [] }
        : `tests/e2e/.auth/${who}.json`,
  });
}

for (const [who, paths] of Object.entries(PAGES) as [
  keyof typeof PAGES,
  readonly string[],
][]) {
  for (const path of paths) {
    test(`a11y ${who} ${path}`, async ({ browser }) => {
      const context = await contextFor(browser, who);
      const page = await context.newPage();
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      // Streamed sections (Suspense) must have replaced their skeletons.
      await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const summary = results.violations.map(
        (v) =>
          `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes
            .slice(0, 3)
            .map((n) => n.target.join(" "))
            .join("\n  ")}`,
      );
      expect(summary, summary.join("\n")).toEqual([]);
      await context.close();
    });
  }
}

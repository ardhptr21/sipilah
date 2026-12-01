import { describe, expect, test } from "bun:test";
import { activeHref, buildNav } from "./navigation";

const facility = "TPS 3R Pilot";
const hrefs = (groups: { items: { href: string }[] }[]) =>
  groups.flatMap((g) => g.items.map((i) => i.href));

describe("buildNav", () => {
  test("petugas: recording + account only, Terima as primary action", () => {
    const nav = buildNav({
      isAdmin: false,
      memberships: [{ role: "petugas", facilityName: facility }],
    });
    expect(hrefs(nav.groups)).toEqual([
      "/app/catat",
      "/app/catat/terima",
      "/app/antrean",
      "/app/konfirmasi",
      "/app/catatan",
      "/app/kendala",
      "/app/pengaturan",
    ]);
    expect(nav.primary?.href).toBe("/app/catat/terima");
    expect(nav.tabs.map((t) => t.href)).toEqual([
      "/app/catat",
      "/app/catat/terima",
      "/app/antrean",
      "/app/pengaturan",
    ]);
    expect(nav.context).toBe("Petugas · TPS 3R Pilot");
  });

  test("DLH: monitoring only, no recording or management links", () => {
    const nav = buildNav({
      isAdmin: false,
      memberships: [{ role: "pemantau_dlh", facilityName: facility }],
    });
    expect(hrefs(nav.groups)).toEqual([
      "/app/ringkasan",
      "/app/neraca",
      "/app/laporan",
      "/app/kendala",
      "/app/audit",
      "/app/pengaturan",
    ]);
    expect(nav.primary).toBeNull();
  });

  test("PJ: monitoring, recording and master data, but not user admin", () => {
    const nav = buildNav({
      isAdmin: false,
      memberships: [{ role: "penanggung_jawab", facilityName: facility }],
    });
    const all = hrefs(nav.groups);
    expect(all).toContain("/app/ringkasan");
    expect(all).toContain("/app/master");
    expect(all).toContain("/app/validasi");
    expect(all).not.toContain("/app/admin/pengguna");
    expect(all).not.toContain("/app/admin/fasilitas");
    expect(all).toContain("/app/audit");
    expect(nav.tabs.length).toBeLessThanOrEqual(4);
  });

  test("admin without facility: management + account", () => {
    const nav = buildNav({ isAdmin: true, memberships: [] });
    expect(hrefs(nav.groups)).toEqual([
      "/app/ringkasan",
      "/app/neraca",
      "/app/laporan",
      "/app/kendala",
      "/app/audit",
      "/app/validasi",
      "/app/master",
      "/app/admin/pengguna",
      "/app/admin/fasilitas",
      "/app/pengaturan",
    ]);
    expect(nav.context).toBe("Admin");
  });
});

describe("activeHref", () => {
  const all = ["/app/catat", "/app/catat/terima", "/app/antrean"];
  test("exact match", () =>
    expect(activeHref("/app/catat", all)).toBe("/app/catat"));
  test("longest prefix wins", () =>
    expect(activeHref("/app/catat/terima", all)).toBe("/app/catat/terima"));
  test("segment boundary only", () =>
    expect(activeHref("/app/catatan", all)).toBeUndefined());
});

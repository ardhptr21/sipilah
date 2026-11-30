import { describe, expect, test } from "bun:test";
import { homePathFor, safeNextPath } from "./roles";

describe("homePathFor", () => {
  test("petugas → catat", () => {
    expect(
      homePathFor({ isAdmin: false, memberships: [{ role: "petugas" }] }),
    ).toBe("/app/catat");
  });
  test("PJ → ringkasan", () => {
    expect(
      homePathFor({
        isAdmin: false,
        memberships: [{ role: "penanggung_jawab" }],
      }),
    ).toBe("/app/ringkasan");
  });
  test("DLH → ringkasan", () => {
    expect(
      homePathFor({ isAdmin: false, memberships: [{ role: "pemantau_dlh" }] }),
    ).toBe("/app/ringkasan");
  });
  test("admin without facility → admin", () => {
    expect(homePathFor({ isAdmin: true, memberships: [] })).toBe(
      "/app/admin/pengguna",
    );
  });
  test("no role → tanpa-akses", () => {
    expect(homePathFor({ isAdmin: false, memberships: [] })).toBe(
      "/app/tanpa-akses",
    );
  });
});

describe("safeNextPath", () => {
  test.each([
    ["/app/catat", "/app/catat"],
    ["/app?x=1", "/app?x=1"],
  ])("keeps %p", (input, out) => expect(safeNextPath(input)).toBe(out));

  test.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "app",
    "",
    null,
  ])("rejects %p", (input) => expect(safeNextPath(input)).toBeNull());
});

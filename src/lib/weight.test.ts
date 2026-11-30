import { describe, expect, test } from "bun:test";
import { formatKg, netDag, parseKg } from "./weight";

describe("parseKg", () => {
  test.each([
    ["12", 1200],
    ["12,5", 1250],
    ["12.34", 1234],
    ["0,01", 1],
    [" 7,05 ", 705],
  ])("%p → %p dag", (input, expected) => {
    expect(parseKg(input)).toBe(expected);
  });

  test.each([
    "",
    "abc",
    "-1",
    "1,234",
    "1.2.3",
    "12,",
  ])("rejects %p", (input) => {
    expect(parseKg(input)).toBeNull();
  });
});

describe("netDag", () => {
  test("gross − tare", () => expect(netDag(5000, 40)).toBe(4960));
  test("tare equal to gross is zero", () => expect(netDag(40, 40)).toBe(0));
  test("tare above gross is rejected", () => expect(netDag(40, 41)).toBeNull());
  test("negative is rejected", () => expect(netDag(-1, 0)).toBeNull());
});

describe("formatKg", () => {
  test("id-ID format", () => expect(formatKg(123456)).toBe("1.234,56"));
});

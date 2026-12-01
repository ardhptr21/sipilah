import { describe, expect, test } from "bun:test";
import {
  dayKeys,
  daysIn,
  operatingDays,
  parsePeriod,
  periodOf,
  shiftPeriod,
  wibDateKey,
} from "./period";

describe("WIB periods", () => {
  test("week starts Monday 00:00 WIB (= Sunday 17:00 UTC)", () => {
    // Wednesday 2 Dec 2026, 10:00 WIB
    const p = periodOf("minggu", new Date("2026-12-02T03:00:00Z"));
    expect(p.from.toISOString()).toBe("2026-11-29T17:00:00.000Z");
    expect(p.to.toISOString()).toBe("2026-12-06T17:00:00.000Z");
    expect(p.key).toBe("2026-11-30");
    expect(p.label).toBe("Minggu 30 Nov – 6 Des 2026");
  });

  test("Sunday 23:30 WIB still belongs to that week", () => {
    const p = periodOf("minggu", new Date("2026-12-06T16:30:00Z"));
    expect(p.key).toBe("2026-11-30");
  });

  test("Monday 00:30 WIB is the next week, though still Sunday in UTC", () => {
    const p = periodOf("minggu", new Date("2026-12-06T17:30:00Z"));
    expect(p.key).toBe("2026-12-07");
  });

  test("month in WIB; 1 Dec 05:00 WIB is December", () => {
    const p = periodOf("bulan", new Date("2026-11-30T22:00:00Z"));
    expect(p.label).toBe("Desember 2026");
    expect(p.from.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(daysIn(p)).toBe(31);
  });

  test("parse, default and shift", () => {
    const w = parsePeriod("minggu", "2026-12-03");
    expect(w.key).toBe("2026-11-30");
    expect(shiftPeriod(w, -1).key).toBe("2026-11-23");
    const m = parsePeriod("bulan", "2026-12-15");
    expect(shiftPeriod(m, 1).label).toBe("Januari 2027");
    expect(shiftPeriod(m, -12).label).toBe("Desember 2025");
    expect(
      parsePeriod("minggu", "garbage", new Date("2026-12-02T03:00:00Z")).key,
    ).toBe("2026-11-30");
    expect(daysIn(w)).toBe(7);
  });
});

describe("operating days (§7.2)", () => {
  const nov = parsePeriod("bulan", "2026-11-01");

  test("day keys are WIB dates", () => {
    const keys = dayKeys(nov);
    expect(keys).toHaveLength(30);
    expect(keys[0]).toBe("2026-11-01");
    expect(keys[29]).toBe("2026-11-30");
    // 23:30 UTC on 30 Nov is already 1 Dec in WIB.
    expect(wibDateKey(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12-01");
  });

  test("a past month: all days minus closures", () => {
    const after = new Date("2026-12-15T00:00:00Z");
    expect(operatingDays(nov, ["2026-11-17", "2026-11-25"], after)).toEqual({
      calendar: 30,
      closed: 2,
      operating: 28,
    });
  });

  test("closures outside the period are ignored", () => {
    const after = new Date("2026-12-15T00:00:00Z");
    expect(
      operatingDays(nov, ["2026-10-31", "2026-12-01"], after).operating,
    ).toBe(30);
  });

  test("the current period counts only days that have started", () => {
    // 10 Nov 08:00 WIB: days 1–10 have started.
    const now = new Date("2026-11-10T01:00:00Z");
    expect(operatingDays(nov, ["2026-11-03", "2026-11-20"], now)).toEqual({
      calendar: 10,
      closed: 1,
      operating: 9,
    });
  });

  test("a future period has no operating days yet", () => {
    const now = new Date("2026-10-20T00:00:00Z");
    expect(operatingDays(nov, [], now).operating).toBe(0);
  });
});

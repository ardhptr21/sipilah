// Reporting periods in Asia/Jakarta (WIB, UTC+7, no DST) — PRD §7.2.
// A week runs Monday 00:00 → next Monday 00:00 WIB; a month is the WIB calendar month.
// `to` is exclusive.

export const PERIOD_KINDS = ["minggu", "bulan"] as const;
export type PeriodKind = (typeof PERIOD_KINDS)[number];

export type Period = {
  kind: PeriodKind;
  from: Date;
  to: Date;
  /** YYYY-MM-DD (WIB) of the first day, used in URLs. */
  key: string;
  label: string;
};

const WIB_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const SHORT_MONTHS = MONTHS.map((m) => m.slice(0, 3));

/** WIB calendar parts of an instant. */
function wibParts(d: Date) {
  const w = new Date(d.getTime() + WIB_MS);
  return {
    y: w.getUTCFullYear(),
    m: w.getUTCMonth(),
    d: w.getUTCDate(),
    dow: (w.getUTCDay() + 6) % 7, // 0 = Monday
  };
}

/** Instant of 00:00 WIB on a WIB calendar date. */
function wibMidnight(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m, d) - WIB_MS);
}

const keyOf = (from: Date) => {
  const p = wibParts(from);
  return `${p.y}-${String(p.m + 1).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
};

export function periodOf(kind: PeriodKind, at: Date): Period {
  const p = wibParts(at);
  if (kind === "bulan") {
    const from = wibMidnight(p.y, p.m, 1);
    const to = wibMidnight(p.y, p.m + 1, 1);
    return { kind, from, to, key: keyOf(from), label: `${MONTHS[p.m]} ${p.y}` };
  }
  const from = wibMidnight(p.y, p.m, p.d - p.dow);
  const to = new Date(from.getTime() + 7 * DAY_MS);
  const a = wibParts(from);
  const b = wibParts(new Date(to.getTime() - 1));
  const label =
    a.m === b.m
      ? `${a.d}–${b.d} ${SHORT_MONTHS[b.m]} ${b.y}`
      : `${a.d} ${SHORT_MONTHS[a.m]} – ${b.d} ${SHORT_MONTHS[b.m]} ${b.y}`;
  return { kind, from, to, key: keyOf(from), label: `Minggu ${label}` };
}

/** Period from URL params (`?periode=minggu&tanggal=2026-11-30`), default: the current one. */
export function parsePeriod(
  kind: string | undefined,
  date: string | undefined,
  now = new Date(),
): Period {
  const k: PeriodKind = kind === "bulan" ? "bulan" : "minggu";
  const match = date?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const at = match
    ? wibMidnight(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : now;
  return periodOf(k, Number.isNaN(at.getTime()) ? now : at);
}

export function shiftPeriod(period: Period, steps: number): Period {
  if (period.kind === "minggu") {
    return periodOf(
      "minggu",
      new Date(period.from.getTime() + steps * 7 * DAY_MS),
    );
  }
  const p = wibParts(period.from);
  return periodOf("bulan", wibMidnight(p.y, p.m + steps, 1));
}

/** Calendar days in the period (operating days before closures, §7.2). */
export function daysIn(period: Period) {
  return Math.round((period.to.getTime() - period.from.getTime()) / DAY_MS);
}

/** WIB calendar date (YYYY-MM-DD) of an instant. */
export function wibDateKey(at: Date) {
  return keyOf(at);
}

/** WIB date keys of every day in the period, in order. */
export function dayKeys(period: Period): string[] {
  return Array.from({ length: daysIn(period) }, (_, i) =>
    keyOf(new Date(period.from.getTime() + i * DAY_MS)),
  );
}

/**
 * Operating days (PRD §7.2): calendar days of the period that have started by
 * `now` (today counts), minus the facility's declared closures.
 */
export function operatingDays(
  period: Period,
  closures: Iterable<string>,
  now = new Date(),
) {
  const closed = new Set(closures);
  const started = dayKeys(period).filter(
    (_, i) => period.from.getTime() + i * DAY_MS <= now.getTime(),
  );
  const closedDays = started.filter((k) => closed.has(k)).length;
  return {
    calendar: started.length,
    closed: closedDays,
    operating: started.length - closedDays,
  };
}

/** 00:00 WIB of a "YYYY-MM-DD" date, or null if it isn't a valid date. */
export function wibDayStart(key: string | undefined): Date | null {
  const m = key?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const at = wibMidnight(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(at.getTime()) || keyOf(at) !== key ? null : at;
}

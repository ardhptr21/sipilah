import { cn } from "cn";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type Period, shiftPeriod } from "@/lib/period";

/**
 * Period switcher for reports (server-rendered links, works without JS):
 * Minggu | Bulan, previous / next, and the facility when there are several.
 */
export function PeriodNav({
  path,
  period,
  facilities,
  facilityId,
}: {
  path: string;
  period: Period;
  facilities: { id: string; name: string }[];
  facilityId: string;
}) {
  const href = (p: Period, f = facilityId) => {
    const q = new URLSearchParams({ periode: p.kind, tanggal: p.key });
    if (facilities.length > 1) q.set("tps", f);
    return `${path}?${q}`;
  };
  const prev = shiftPeriod(period, -1);
  const next = shiftPeriod(period, 1);
  const isFuture = next.from.getTime() > Date.now();
  const toggle = (kind: "minggu" | "bulan") => {
    const q = new URLSearchParams({ periode: kind, tanggal: period.key });
    if (facilities.length > 1) q.set("tps", facilityId);
    return `${path}?${q}`;
  };

  return (
    <div className="flex flex-col gap-3">
      {facilities.length > 1 && (
        <nav aria-label="TPS 3R" className="flex flex-wrap gap-2">
          {facilities.map((f) => (
            <Link
              key={f.id}
              href={href(period, f.id)}
              aria-current={f.id === facilityId ? "page" : undefined}
              className={cn(
                "rounded-md border-2 border-ink px-3 py-1.5 text-sm font-bold",
                f.id === facilityId
                  ? "bg-secondary shadow-brutal-sm"
                  : "bg-white hover:bg-muted",
              )}
            >
              {f.name}
            </Link>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex overflow-hidden rounded-md border-2 border-ink">
          {(["minggu", "bulan"] as const).map((kind, i) => (
            <Link
              key={kind}
              href={toggle(kind)}
              aria-current={period.kind === kind ? "page" : undefined}
              className={cn(
                "px-4 py-2 font-heading text-sm font-bold",
                i > 0 && "border-l-2 border-ink",
                period.kind === kind
                  ? "bg-secondary"
                  : "bg-white hover:bg-muted",
              )}
            >
              {kind === "minggu" ? "Mingguan" : "Bulanan"}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={href(prev)}
            aria-label="Periode sebelumnya"
            className="grid size-10 place-items-center rounded-md border-2 border-ink bg-white hover:bg-muted"
          >
            <ChevronLeft aria-hidden className="size-5" />
          </Link>
          <p
            data-testid="period-label"
            className="min-w-52 text-center font-heading text-lg font-bold"
          >
            {period.label}
          </p>
          {isFuture ? (
            <span className="grid size-10 place-items-center rounded-md border-2 border-ink/30 text-ink/30">
              <ChevronRight aria-hidden className="size-5" />
            </span>
          ) : (
            <Link
              href={href(next)}
              aria-label="Periode berikutnya"
              className="grid size-10 place-items-center rounded-md border-2 border-ink bg-white hover:bg-muted"
            >
              <ChevronRight aria-hidden className="size-5" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

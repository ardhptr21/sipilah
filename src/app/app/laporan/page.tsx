import type { Metadata } from "next";
import { Suspense } from "react";
import { LogoMark } from "@/components/brand/logo";
import { PeriodNav } from "@/components/reports/period-nav";
import { PrintButton } from "@/components/reports/print-button";
import { FacilityCardsSkeleton } from "@/components/skeletons";
import { formatPercent, residueRatio } from "@/lib/balance";
import { formatDateTime } from "@/lib/format";
import { ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL } from "@/lib/issues";
import {
  operatingDays,
  parsePeriod,
  periodOf,
  shiftPeriod,
} from "@/lib/period";
import { formatKg } from "@/lib/weight";
import { computeBalance } from "@/server/balance";
import {
  closureDates,
  pendingInPeriod,
  periodTotals,
  weeklyTrend,
} from "@/server/dashboard";
import { db } from "@/server/db";
import { listIssues } from "@/server/issue-queries";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Laporan" };

// Printable report (PRD §14 /app/laporan, FK08): one A4 page for DLH and the
// facility, from validated records only. "Cetak / simpan PDF" uses the
// browser's print dialog; the app navigation is hidden in print.

export default function LaporanPage({
  searchParams,
}: PageProps<"/app/laporan">) {
  return (
    <Suspense fallback={<FacilityCardsSkeleton />}>
      <Report searchParams={searchParams} />
    </Suspense>
  );
}

const kg = (dag: number) => `${formatKg(dag)} kg`;

async function Report({
  searchParams,
}: {
  searchParams: PageProps<"/app/laporan">["searchParams"];
}) {
  const { facilities } = await requireViewer("/app/laporan");
  const params = await searchParams;
  const period = parsePeriod(
    (params.periode as string | undefined) ?? "bulan",
    params.tanggal as string | undefined,
  );
  const facility = facilities.find((f) => f.id === params.tps) ?? facilities[0];
  const facilityId = facility.id;
  const prevPeriod = shiftPeriod(period, -1);

  const weeks: { key: string; from: Date; to: Date }[] = [];
  for (
    let w = periodOf("minggu", period.from);
    w.from < period.to;
    w = shiftPeriod(w, 1)
  ) {
    weeks.push(w);
  }

  const [
    { totals, categories },
    { totals: prev },
    balance,
    trend,
    pending,
    closures,
    openIssues,
  ] = await Promise.all([
    periodTotals(db, facilityId, period),
    periodTotals(db, facilityId, prevPeriod),
    computeBalance(db, facilityId, period),
    weeklyTrend(db, facilityId, weeks),
    pendingInPeriod(db, facilityId, period),
    closureDates(db, facilityId, period),
    listIssues([facilityId], true),
  ]);
  const days = operatingDays(period, closures);
  const ratio = residueRatio(totals.residuKeluar, totals.masuk);
  const prevRatio = residueRatio(prev.residuKeluar, prev.masuk);
  const maxWeek = Math.max(1, ...trend.map((t) => t.masuk));
  const csv = new URLSearchParams({
    tps: facilityId,
    periode: period.kind,
    tanggal: period.key,
  });

  const rows: [string, number, number][] = [
    ["Sampah diterima", totals.masuk, prev.masuk],
    ["  ditimbang", totals.masukDitimbang, prev.masukDitimbang],
    ["  perkiraan", totals.masukPerkiraan, prev.masukPerkiraan],
    ["Produk disalurkan", totals.produkKeluar, prev.produkKeluar],
    ["Residu ke TPA", totals.residuKeluar, prev.residuKeluar],
    ["Susut", totals.susut, prev.susut],
  ];
  const change = (now: number, before: number) =>
    before === 0
      ? "—"
      : `${now >= before ? "+" : "−"}${Math.abs(((now - before) / before) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <PeriodNav
          path="/app/laporan"
          period={period}
          facilities={facilities}
          facilityId={facilityId}
        />
        <div className="flex flex-wrap gap-3">
          <a
            href={`/api/laporan?${csv}`}
            className="inline-flex h-11 items-center rounded-md border-2 border-ink bg-white px-4 font-heading font-bold shadow-brutal-sm hover:bg-muted"
          >
            Unduh CSV
          </a>
          <PrintButton />
        </div>
      </div>

      <article
        data-testid="report"
        className="mx-auto w-full max-w-[210mm] bg-white p-8 text-ink shadow-brutal-lg ring-3 ring-ink print:max-w-none print:p-0 print:shadow-none print:ring-0"
      >
        <header className="flex items-start justify-between gap-4 border-b-3 border-ink pb-4">
          <div>
            <p className="text-sm font-bold">
              Laporan {period.kind === "bulan" ? "bulanan" : "mingguan"} TPS 3R
            </p>
            <h1 className="mt-1 text-3xl">{facility.name}</h1>
            <p className="mt-1 text-lg font-bold">{period.label}</p>
          </div>
          <div className="flex items-center gap-2 text-right text-xs">
            <span>
              SiPilah 3R
              <br />
              Kota Semarang
            </span>
            <LogoMark size={48} />
          </div>
        </header>

        <section className="mt-5 grid grid-cols-4 gap-3 text-center">
          <Figure label="Diterima" value={kg(totals.masuk)} />
          <Figure label="Produk" value={kg(totals.produkKeluar)} />
          <Figure label="Residu ke TPA" value={kg(totals.residuKeluar)} />
          <Figure
            label="Rasio residu"
            value={ratio === null ? "—" : formatPercent(ratio)}
          />
        </section>

        <section className="mt-6">
          <h2 className="text-lg">Ringkasan aliran</h2>
          <table className="mt-2 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-ink text-left">
                <th className="py-1.5">Aliran</th>
                <th className="py-1.5 text-right">{period.label}</th>
                <th className="py-1.5 text-right">{prevPeriod.label}</th>
                <th className="py-1.5 text-right">Perubahan</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, now, before]) => (
                <tr key={label} className="border-b border-ink/20">
                  <td className="py-1.5 whitespace-pre">{label}</td>
                  <td className="py-1.5 text-right font-mono">{kg(now)}</td>
                  <td className="py-1.5 text-right font-mono">{kg(before)}</td>
                  <td className="py-1.5 text-right font-mono">
                    {change(now, before)}
                  </td>
                </tr>
              ))}
              <tr className="border-b border-ink/20">
                <td className="py-1.5">Rasio residu</td>
                <td className="py-1.5 text-right font-mono">
                  {ratio === null ? "—" : formatPercent(ratio)}
                </td>
                <td className="py-1.5 text-right font-mono">
                  {prevRatio === null ? "—" : formatPercent(prevRatio)}
                </td>
                <td className="py-1.5 text-right font-mono">
                  {ratio === null || prevRatio === null
                    ? "—"
                    : `${((ratio - prevRatio) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1, signDisplay: "always" })} poin`}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <div className="mt-6 grid grid-cols-2 gap-6">
          <section>
            <h2 className="text-lg">Per kategori</h2>
            {categories.length === 0 ? (
              <p className="mt-2 text-sm">Belum ada sampah tervalidasi.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                {categories.map((c) => (
                  <li key={c.id} className="flex items-center gap-2">
                    <span
                      className={`size-3 shrink-0 border border-ink bg-${c.colorToken}`}
                    />
                    <span className="flex-1">{c.name}</span>
                    <span className="font-mono">{kg(c.dag)}</span>
                    <span className="w-12 text-right font-mono text-xs">
                      {totals.masuk
                        ? `${Math.round((c.dag / totals.masuk) * 100)}%`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h2 className="text-lg">Masuk per minggu</h2>
            <ul className="mt-2 flex flex-col gap-1.5 text-sm">
              {trend.map((t) => (
                <li key={t.week} className="flex items-center gap-2">
                  <span className="w-12 font-mono text-xs">
                    {t.week.slice(8)}/{t.week.slice(5, 7)}
                  </span>
                  <span className="h-3 flex-1 border border-ink bg-muted">
                    <span
                      className="block h-full bg-primary"
                      style={{ width: `${(t.masuk / maxWeek) * 100}%` }}
                    />
                  </span>
                  <span className="w-20 text-right font-mono text-xs">
                    {formatKg(t.masuk)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="mt-6">
          <h2 className="text-lg">Neraca massa</h2>
          {balance.selisih === null ? (
            <p className="mt-2 text-sm">
              Tidak dapat dihitung: stok opname tervalidasi di awal dan akhir
              periode belum ada.
            </p>
          ) : (
            <dl className="mt-2 grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="font-bold">Stok awal</dt>
                <dd className="font-mono">
                  {kg(balance.opening?.totalDag ?? 0)}
                </dd>
              </div>
              <div>
                <dt className="font-bold">Stok akhir</dt>
                <dd className="font-mono">
                  {kg(balance.closing?.totalDag ?? 0)}
                </dd>
              </div>
              <div>
                <dt className="font-bold">Selisih</dt>
                <dd className="font-mono">{kg(balance.selisih)}</dd>
              </div>
            </dl>
          )}
        </section>

        <section className="mt-6">
          <h2 className="text-lg">Kendala terbuka ({openIssues.length})</h2>
          {openIssues.length === 0 ? (
            <p className="mt-2 text-sm">Tidak ada kendala terbuka.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {openIssues.slice(0, 8).map((i) => (
                <li key={i.id}>
                  <span className="font-bold">{ISSUE_TYPE_LABEL[i.type]}</span>{" "}
                  ({i.severity}, {ISSUE_STATUS_LABEL[i.status].toLowerCase()}) ·{" "}
                  {i.impact}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-6 rounded-sm border-2 border-ink p-3 text-xs">
          <p>
            <span className="font-bold">Catatan data.</span> {days.operating}{" "}
            hari operasional
            {days.closed > 0 ? ` (${days.closed} hari tutup)` : ""}. Angka dari
            catatan tervalidasi;{" "}
            {pending > 0
              ? `${pending} catatan periode ini masih menunggu validasi dan belum dihitung.`
              : "tidak ada catatan yang menunggu validasi."}
          </p>
        </section>

        <footer className="mt-8 flex items-end justify-between gap-6 text-xs">
          <p>Dibuat {formatDateTime(new Date())} dari SiPilah 3R.</p>
          <div className="w-56 text-center">
            <p>Penanggung jawab TPS 3R</p>
            <div className="mt-14 border-t border-ink pt-1">
              (nama dan tanda tangan)
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-sm border-2 border-ink p-2">
      <p className="text-xs font-bold">{label}</p>
      <p className="font-heading text-lg font-bold">{value}</p>
    </div>
  );
}

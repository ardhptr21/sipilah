import { cn } from "cn";
import { Download, Smartphone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import { PeriodNav } from "@/components/reports/period-nav";
import { TrendChart } from "@/components/reports/trend-chart";
import { FacilityCardsSkeleton } from "@/components/skeletons";
import { formatPercent, residueRatio } from "@/lib/balance";
import { formatDateTime } from "@/lib/format";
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
  facilityDevices,
  pendingInPeriod,
  periodTotals,
  weeklyTrend,
} from "@/server/dashboard";
import { db } from "@/server/db";
import { openIssueCounts } from "@/server/issue-queries";
import { type SetupStep, setupSteps } from "@/server/setup";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Ringkasan" };

const TREND_WEEKS = 8;
const STALE_SYNC_MS = 24 * 60 * 60 * 1000;
const MAX_DEVICES = 6;

export default function RingkasanPage({
  searchParams,
}: PageProps<"/app/ringkasan">) {
  return (
    <>
      <PageTitle
        title="Ringkasan"
        description="Angka dari catatan tervalidasi. Kualitas data ditampilkan di atas agar angka tidak dibaca tanpa konteks."
      />
      <Suspense fallback={<FacilityCardsSkeleton />}>
        <Ringkasan searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Ringkasan({
  searchParams,
}: {
  searchParams: PageProps<"/app/ringkasan">["searchParams"];
}) {
  const { user, facilities } = await requireViewer("/app/ringkasan");
  const params = await searchParams;
  const period = parsePeriod(
    params.periode as string | undefined,
    params.tanggal as string | undefined,
  );
  const facilityId =
    facilities.find((f) => f.id === params.tps)?.id ?? facilities[0].id;

  const lastWeek = periodOf("minggu", new Date(period.to.getTime() - 1));
  const weeks = Array.from({ length: TREND_WEEKS }, (_, i) =>
    shiftPeriod(lastWeek, i - TREND_WEEKS + 1),
  );

  const [
    { totals, categories },
    trend,
    pending,
    devices,
    balance,
    issues,
    closures,
    previous,
  ] = await Promise.all([
    periodTotals(db, facilityId, period),
    weeklyTrend(db, facilityId, weeks),
    pendingInPeriod(db, facilityId, period),
    facilityDevices(db, facilityId),
    computeBalance(db, facilityId, period),
    openIssueCounts(facilityId),
    closureDates(db, facilityId, period),
    periodTotals(db, facilityId, shiftPeriod(period, -1)),
  ]);
  const prev = previous.totals;
  const prevRatio = residueRatio(prev.residuKeluar, prev.masuk);
  const vs = period.kind === "minggu" ? "minggu lalu" : "bulan lalu";
  const days = operatingDays(period, closures);
  const ratio = residueRatio(totals.residuKeluar, totals.masuk);
  const maxCategory = Math.max(1, ...categories.map((c) => c.dag));
  const knownPending = devices.reduce((s, d) => s + d.reportedPending, 0);
  const shownDevices = devices.slice(0, MAX_DEVICES);
  const canValidate =
    user.isAdmin ||
    user.memberships.some(
      (m) => m.facilityId === facilityId && m.role === "penanggung_jawab",
    );
  const steps = canValidate ? await setupSteps(db, facilityId, user) : [];
  const stepsLeft = steps.filter((st) => !st.done).length;
  const csv = new URLSearchParams({
    tps: facilityId,
    periode: period.kind,
    tanggal: period.key,
  });
  const neracaHref = `/app/neraca?${csv}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PeriodNav
          path="/app/ringkasan"
          period={period}
          facilities={facilities}
          facilityId={facilityId}
        />
        <a
          href={`/api/laporan?${csv}`}
          className="inline-flex h-11 items-center gap-2 rounded-md border-2 border-ink bg-white px-4 font-heading font-bold shadow-brutal-sm hover:bg-muted"
        >
          <Download aria-hidden className="size-5" /> Unduh CSV
        </a>
      </div>

      {stepsLeft > 0 && <SetupChecklist steps={steps} left={stepsLeft} />}

      {/* Data quality first (PRD FK08): read the numbers with this in mind. */}
      <section
        aria-label="Kualitas data"
        className="grid gap-3 rounded-md border-3 border-ink bg-card p-4 shadow-brutal sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      >
        <Quality label="Hari operasional" value={`${days.operating} hari`}>
          {days.closed > 0
            ? `${days.calendar} hari kalender, ${days.closed} hari tutup.`
            : `${days.calendar} hari kalender, tanpa hari tutup.`}
          {canValidate && (
            <>
              {" "}
              <Link
                href="/app/master?tab=libur"
                className="font-bold underline"
              >
                Atur hari tutup
              </Link>
            </>
          )}
        </Quality>
        <Quality
          label="Menunggu validasi"
          value={`${pending} catatan`}
          tone={pending > 0 ? "warn" : "ok"}
        >
          {pending > 0 ? (
            canValidate ? (
              <Link href="/app/validasi" className="font-bold underline">
                Belum dihitung. Validasi →
              </Link>
            ) : (
              "Belum dihitung sampai divalidasi PJ."
            )
          ) : (
            "Semua catatan periode ini sudah diputuskan."
          )}
        </Quality>
        <Quality
          label="Antrean di perangkat"
          value={`${knownPending} catatan`}
          tone={knownPending > 0 ? "warn" : "ok"}
        >
          Dilaporkan perangkat saat terakhir sinkron.
        </Quality>
        <Quality
          label="Kendala terbuka"
          value={`${issues.open} kendala`}
          tone={issues.high > 0 ? "warn" : issues.open > 0 ? "neutral" : "ok"}
        >
          <Link href="/app/kendala" className="font-bold underline">
            {issues.high > 0
              ? `${issues.high} berdampak tinggi →`
              : issues.unverified > 0
                ? `${issues.unverified} belum diverifikasi →`
                : "Buka papan kendala →"}
          </Link>
        </Quality>
        <Quality
          label="Neraca massa"
          value={
            balance.selisih === null
              ? "Tidak dapat dihitung"
              : balance.selisih === 0
                ? "Seimbang"
                : `Selisih ${balance.selisih < 0 ? "−" : ""}${formatKg(Math.abs(balance.selisih))} kg`
          }
          tone={balance.selisih === 0 ? "ok" : "warn"}
        >
          <Link href={neracaHref} className="font-bold underline">
            Buka neraca →
          </Link>
        </Quality>
      </section>

      <section
        aria-label="Angka utama"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      >
        <Kpi
          label="Masuk"
          value={totals.masuk}
          previous={prev.masuk}
          vs={vs}
          testId="kpi-masuk"
        >
          ditimbang {formatKg(totals.masukDitimbang)} · perkiraan{" "}
          {formatKg(totals.masukPerkiraan)}
        </Kpi>
        <Kpi
          label="Produk keluar"
          value={totals.produkKeluar}
          previous={prev.produkKeluar}
          vs={vs}
        >
          disalurkan ke pengepul/bank sampah
        </Kpi>
        <Kpi
          label="Residu ke TPA"
          value={totals.residuKeluar}
          previous={prev.residuKeluar}
          vs={vs}
          goodWhen="down"
        >
          diangkut keluar
        </Kpi>
        <div
          data-testid="kpi-ratio"
          className="rounded-md border-3 border-ink bg-accent p-4 shadow-brutal"
        >
          <p className="font-heading text-sm font-bold">Rasio residu</p>
          <p className="font-mono text-2xl font-bold xl:text-[1.7rem]">
            {formatPercent(ratio)}
          </p>
          <p className="text-xs">
            residu ke TPA ÷ masuk{ratio === null ? " (belum ada masuk)" : ""}
          </p>
          {ratio !== null && prevRatio !== null && (
            <Delta
              change={(ratio - prevRatio) * 100}
              unit=" poin"
              vs={vs}
              goodWhen="down"
            />
          )}
        </div>
        <Kpi
          label="Susut"
          value={totals.susut}
          previous={prev.susut}
          vs={vs}
          goodWhen="down"
        >
          tercatat dengan alasan
        </Kpi>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section className="rounded-md border-3 border-ink bg-card p-5 shadow-brutal">
          <h2 className="text-xl">Masuk per kategori</h2>
          {categories.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Belum ada penerimaan tervalidasi pada periode ini.
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {categories.map((c) => (
                <li key={c.id} className="grid gap-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-bold">{c.name}</span>
                    <span className="font-mono">
                      {formatKg(c.dag)} kg ·{" "}
                      {Math.round((c.dag / Math.max(1, totals.masuk)) * 100)}%
                    </span>
                  </div>
                  <div className="h-3 rounded-sm bg-ink/5">
                    <div
                      className={cn("h-3 rounded-r-sm", `bg-${c.colorToken}`)}
                      style={{ width: `${(c.dag / maxCategory) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-md border-3 border-ink bg-white p-5 shadow-brutal">
          <h2 className="text-xl">Tren {TREND_WEEKS} minggu</h2>
          <p className="mb-3 text-sm text-muted-foreground">
            Masuk vs residu ke TPA, kg tervalidasi per minggu.
          </p>
          <TrendChart
            data={trend.map((t, i) => ({
              week: t.week,
              label: shortDate(weeks[i].key),
              masuk: t.masuk,
              residu: t.residuKeluar,
            }))}
          />
        </section>
      </div>

      <section className="rounded-md border-3 border-ink bg-card p-5 shadow-brutal">
        <h2 className="text-xl">Perangkat pencatat</h2>
        {devices.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Belum ada perangkat yang sinkron.
          </p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {shownDevices.map((d, i) => {
              const stale =
                !d.lastSyncAt ||
                Date.now() - d.lastSyncAt.getTime() > STALE_SYNC_MS;
              return (
                <li
                  // biome-ignore lint/suspicious/noArrayIndexKey: devices have no display key
                  key={i}
                  className="flex items-center gap-3 rounded-md border-2 border-ink bg-white p-3"
                >
                  <Smartphone aria-hidden className="size-5 shrink-0" />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-bold">{d.userName}</p>
                    <p
                      className={cn(
                        "font-mono text-xs",
                        stale && "font-bold text-destructive-text",
                      )}
                    >
                      sinkron terakhir{" "}
                      {d.lastSyncAt
                        ? formatDateTime(d.lastSyncAt)
                        : "belum pernah"}
                    </p>
                  </div>
                  {d.reportedPending > 0 && (
                    <span className="border-2 border-ink bg-secondary px-2 text-xs font-bold">
                      {d.reportedPending} antre
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {devices.length > MAX_DEVICES && (
          <p className="mt-2 text-sm text-muted-foreground">
            +{devices.length - MAX_DEVICES} perangkat lain aktif 14 hari
            terakhir.
          </p>
        )}
      </section>
    </div>
  );
}

const SHORT_MONTH = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

/** "2026-11-30" → "30 Nov" (week start, WIB). */
function shortDate(key: string) {
  const [, m, d] = key.split("-").map(Number);
  return `${d} ${SHORT_MONTH[m - 1]}`;
}

/** ▲/▼ against the previous period; green when the change is the good kind. */
function Delta({
  change,
  unit,
  vs,
  goodWhen = "up",
}: {
  change: number;
  unit: string;
  vs: string;
  goodWhen?: "up" | "down";
}) {
  if (!Number.isFinite(change)) return null;
  const flat = Math.abs(change) < 0.5;
  const good = goodWhen === "up" ? change > 0 : change < 0;
  const text = flat
    ? `sama dengan ${vs}`
    : `${change > 0 ? "▲" : "▼"} ${Math.abs(change).toLocaleString("id-ID", { maximumFractionDigits: 1 })}${unit} vs ${vs}`;
  return (
    <p
      data-testid="kpi-delta"
      className={`mt-1 inline-block rounded-sm border-2 border-ink px-1.5 text-xs font-bold ${flat ? "bg-muted" : good ? "bg-primary" : "bg-destructive"}`}
    >
      {text}
    </p>
  );
}

function Kpi({
  label,
  value,
  previous,
  vs,
  goodWhen = "up",
  children,
  testId,
}: {
  label: string;
  value: number;
  previous?: number;
  vs?: string;
  goodWhen?: "up" | "down";
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className="rounded-md border-3 border-ink bg-card p-4 shadow-brutal"
    >
      <p className="font-heading text-sm font-bold">{label}</p>
      <p className="font-mono text-2xl font-bold break-all xl:text-[1.7rem]">
        {formatKg(value)}
        <span className="ml-1 text-base">kg</span>
      </p>
      <p className="text-xs text-muted-foreground">{children}</p>
      {previous !== undefined &&
        vs &&
        (previous > 0 || value > 0) &&
        (previous === 0 ? (
          <p className="mt-1 inline-block rounded-sm border-2 border-ink bg-muted px-1.5 text-xs font-bold">
            {vs}: belum ada
          </p>
        ) : (
          <Delta
            change={((value - previous) / previous) * 100}
            unit="%"
            vs={vs}
            goodWhen={goodWhen}
          />
        ))}
    </div>
  );
}

function SetupChecklist({ steps, left }: { steps: SetupStep[]; left: number }) {
  return (
    <section
      aria-labelledby="siapkan-h"
      data-testid="setup-checklist"
      className="rounded-md border-3 border-ink bg-secondary p-5 shadow-brutal"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="siapkan-h" className="text-xl">
          Siapkan TPS 3R
        </h2>
        <p className="font-mono text-sm font-bold">
          {steps.length - left}/{steps.length} selesai
        </p>
      </div>
      <p className="mt-1 text-sm">
        Lengkapi langkah ini agar formulir petugas dan neraca massa bisa
        dipakai. Kartu ini hilang sendiri setelah semuanya selesai.
      </p>
      <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((st) => {
          const body = (
            <>
              <span
                aria-hidden
                className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-sm border-2 border-ink text-xs font-bold ${st.done ? "bg-primary" : "bg-white"}`}
              >
                {st.done ? "✓" : ""}
              </span>
              <span>
                <span
                  className={`block font-bold ${st.done ? "line-through" : ""}`}
                >
                  {st.label}
                  <span className="sr-only">
                    {st.done ? " (selesai)" : " (belum)"}
                  </span>
                </span>
                <span className="block text-xs text-muted-foreground">
                  {st.hint}
                </span>
              </span>
            </>
          );
          const box = `flex items-start gap-3 rounded-md border-2 border-ink p-3 ${st.done ? "bg-card/60" : "bg-card shadow-brutal-sm"}`;
          return (
            <li key={st.key}>
              {st.href ? (
                <Link href={st.href} className={`${box} hover:bg-muted`}>
                  {body}
                </Link>
              ) : (
                <div className={box}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Quality({
  label,
  value,
  tone = "neutral",
  children,
}: {
  label: string;
  value: string;
  tone?: "ok" | "warn" | "neutral";
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-md border-2 border-ink p-3",
        tone === "ok" && "bg-primary/25",
        tone === "warn" && "bg-secondary/60",
        tone === "neutral" && "bg-white",
      )}
    >
      <p className="font-mono text-[11px] font-bold tracking-wider uppercase">
        {label}
      </p>
      <p className="font-heading text-lg font-bold">{value}</p>
      <p className="text-xs">{children}</p>
    </div>
  );
}

import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PublicShell, PublicTitle } from "@/components/public/public-shell";
import { FacilitySwitcher } from "@/components/reports/facility-switcher";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPercent } from "@/lib/balance";
import { formatDateTime } from "@/lib/format";
import { formatKg } from "@/lib/weight";
import { type FacilityResults, publicResults } from "@/server/public-data";

export const metadata: Metadata = {
  title: "Hasil TPS 3R",
  description:
    "Berapa kilogram sampah diterima, diolah jadi produk, dan yang masih ke TPA Jatibarang. Data bulanan tervalidasi.",
};

export default function HasilPage({ searchParams }: PageProps<"/hasil">) {
  return (
    <PublicShell active="/hasil">
      <PublicTitle
        title="Hasil TPS 3R"
        description="Angka bulanan dari catatan yang sudah divalidasi penanggung jawab. Tanpa data pribadi."
      />
      <Suspense fallback={<Skeleton className="h-72" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </PublicShell>
  );
}

async function Results({
  searchParams,
}: {
  searchParams: PageProps<"/hasil">["searchParams"];
}) {
  await connection(); // request time only: never read the database at build
  const [params, { facilities, generatedAt }] = await Promise.all([
    searchParams,
    publicResults(),
  ]);
  if (facilities.length === 0) {
    return (
      <p className="text-muted-foreground">Belum ada TPS 3R yang aktif.</p>
    );
  }
  // One TPS 3R at a time, chosen with the picker (?tps=).
  const selected =
    facilities.find((f) => f.facilityId === params.tps) ?? facilities[0];
  return (
    <div className="flex flex-col gap-8">
      {facilities.length > 1 && (
        <FacilitySwitcher
          key={selected.facilityId}
          path="/hasil"
          facilities={facilities.map((f) => ({
            id: f.facilityId,
            name: f.name,
          }))}
          facilityId={selected.facilityId}
          params={{}}
        />
      )}
      {[selected].map((f) => {
        const latest = f.months[0];
        return (
          <section
            key={f.facilityId}
            className="flex flex-col gap-4"
            data-testid="hasil-facility"
          >
            <h2 className="text-2xl">
              {f.name}
              {f.kelurahan && (
                <span className="ml-2 text-base font-normal text-muted-foreground">
                  {f.kelurahan}
                </span>
              )}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tile
                label={`Diterima · ${latest.label}`}
                value={`${formatKg(latest.masukDag)} kg`}
                tone="bg-cat-organik"
              />
              <Tile
                label="Produk disalurkan"
                value={`${formatKg(latest.produkDag)} kg`}
                tone="bg-secondary"
              />
              <Tile
                label="Residu ke TPA"
                value={`${formatKg(latest.residuDag)} kg`}
                tone="bg-cat-residu"
              />
              <Tile
                label="Rasio residu"
                value={formatPercent(latest.ratio)}
                tone="bg-accent"
              />
            </div>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
              <Impact impact={f.impact} />
              <MonthlyTrend months={f.months} />
            </div>
            <div className="overflow-x-auto rounded-md border-3 border-ink bg-card shadow-brutal">
              <table className="w-full min-w-[36rem] border-collapse text-sm">
                <thead>
                  <tr className="border-b-3 border-ink text-left">
                    <th className="p-3">Bulan</th>
                    <th className="p-3 text-right">Hari operasional</th>
                    <th className="p-3 text-right">Diterima (kg)</th>
                    <th className="p-3 text-right">Produk (kg)</th>
                    <th className="p-3 text-right">Residu ke TPA (kg)</th>
                    <th className="p-3 text-right">Rasio residu</th>
                  </tr>
                </thead>
                <tbody>
                  {f.months.map((m) => (
                    <tr
                      key={m.label}
                      className="border-b-2 border-ink/10 last:border-0"
                    >
                      <td className="p-3 font-bold">{m.label}</td>
                      <td className="p-3 text-right font-mono">{m.days}</td>
                      <td className="p-3 text-right font-mono">
                        {formatKg(m.masukDag)}
                      </td>
                      <td className="p-3 text-right font-mono">
                        {formatKg(m.produkDag)}
                      </td>
                      <td className="p-3 text-right font-mono">
                        {formatKg(m.residuDag)}
                      </td>
                      <td className="p-3 text-right font-mono">
                        {formatPercent(m.ratio)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
      <p className="text-sm text-muted-foreground">
        Diperbarui tiap jam · terakhir {formatDateTime(generatedAt)} WIB. Rasio
        residu = residu ke TPA ÷ sampah diterima; "—" bila belum ada sampah
        diterima. Bulan berjalan masih bisa bertambah setelah validasi.
      </p>
    </div>
  );
}

function Impact({ impact }: { impact: FacilityResults["impact"] }) {
  const kept = Math.max(0, impact.masukDag - impact.residuDag);
  const since = impact.since
    ? new Intl.DateTimeFormat("id-ID", {
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(new Date(impact.since))
    : null;
  return (
    <section
      data-testid="hasil-impact"
      className="flex flex-col justify-between gap-3 rounded-md border-3 border-ink bg-primary p-5 shadow-brutal"
    >
      <div>
        <h3 className="text-lg">Tidak berakhir di TPA</h3>
        <p className="text-sm">
          {since ? `Sejak ${since}` : "Belum ada catatan tervalidasi"}
        </p>
      </div>
      <p className="font-heading text-5xl leading-none font-bold">
        {formatKg(kept)}
        <span className="ml-2 text-2xl">kg</span>
      </p>
      <p className="text-xs">
        Sampah diterima ({formatKg(impact.masukDag)} kg) dikurangi residu yang
        diangkut ke TPA ({formatKg(impact.residuDag)} kg). Sebagian masih
        tersimpan atau sedang diolah di TPS 3R.
      </p>
    </section>
  );
}

/** Received vs residue out per month, oldest first, as paired bars. */
function MonthlyTrend({ months }: { months: FacilityResults["months"] }) {
  const ordered = [...months].reverse();
  const max = Math.max(
    1,
    ...ordered.map((m) => Math.max(m.masukDag, m.residuDag)),
  );
  return (
    <section className="rounded-md border-3 border-ink bg-card p-5 shadow-brutal">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg">Tren {ordered.length} bulan</h3>
        <p className="flex gap-3 text-xs font-bold">
          <span className="inline-flex items-center gap-1">
            <span className="size-3 border-2 border-ink bg-cat-organik" />
            Diterima
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-3 border-2 border-ink bg-cat-residu" />
            Residu ke TPA
          </span>
        </p>
      </div>
      <ol className="mt-4 flex flex-col gap-2.5" aria-label="Tren bulanan">
        {ordered.map((m) => (
          <li
            key={m.label}
            className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-3"
          >
            <span className="text-sm font-bold">
              {m.label.split(" ")[0].slice(0, 3)}{" "}
              {m.label.split(" ")[1]?.slice(2)}
            </span>
            <span className="flex flex-col gap-1">
              <span className="flex items-center gap-2">
                <span
                  className="h-3.5 border-2 border-ink bg-cat-organik"
                  style={{
                    width: `${Math.max((m.masukDag / max) * 100, m.masukDag ? 1 : 0)}%`,
                  }}
                />
                <span className="font-mono text-xs whitespace-nowrap">
                  {formatKg(m.masukDag)}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <span
                  className="h-3.5 border-2 border-ink bg-cat-residu"
                  style={{
                    width: `${Math.max((m.residuDag / max) * 100, m.residuDag ? 1 : 0)}%`,
                  }}
                />
                <span className="font-mono text-xs whitespace-nowrap">
                  {formatKg(m.residuDag)}
                </span>
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Tile({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: string;
}) {
  return (
    <div className={`rounded-md border-3 border-ink p-4 shadow-brutal ${tone}`}>
      <p className="font-heading text-sm font-bold">{label}</p>
      <p className="font-mono text-3xl font-bold break-all">{value}</p>
    </div>
  );
}

import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PublicShell, PublicTitle } from "@/components/public/public-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPercent } from "@/lib/balance";
import { formatDateTime } from "@/lib/format";
import { formatKg } from "@/lib/weight";
import { publicResults } from "@/server/public-data";

export const metadata: Metadata = {
  title: "Hasil TPS 3R",
  description:
    "Berapa kilogram sampah diterima, diolah jadi produk, dan yang masih ke TPA Jatibarang. Data bulanan tervalidasi.",
};

export default function HasilPage() {
  return (
    <PublicShell active="/hasil">
      <PublicTitle
        title="Hasil TPS 3R"
        description="Angka bulanan dari catatan yang sudah divalidasi penanggung jawab. Tanpa data pribadi."
      />
      <Suspense fallback={<Skeleton className="h-72" />}>
        <Results />
      </Suspense>
    </PublicShell>
  );
}

async function Results() {
  await connection(); // request time only: never read the database at build
  const { facilities, generatedAt } = await publicResults();
  if (facilities.length === 0) {
    return (
      <p className="text-muted-foreground">Belum ada TPS 3R yang aktif.</p>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      {facilities.map((f) => {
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

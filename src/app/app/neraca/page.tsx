import { cn } from "cn";
import { AlertTriangle, CheckCircle2, ClipboardX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import { PeriodNav } from "@/components/reports/period-nav";
import { FacilityCardsSkeleton } from "@/components/skeletons";
import { formatDateTime } from "@/lib/format";
import { parsePeriod } from "@/lib/period";
import { RECORD_LABEL } from "@/lib/records";
import { BUCKET_LABEL, STOCK_BUCKETS } from "@/lib/stock";
import { formatKg } from "@/lib/weight";
import { computeBalance } from "@/server/balance";
import { db } from "@/server/db";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Neraca massa" };

export default function NeracaPage({ searchParams }: PageProps<"/app/neraca">) {
  return (
    <>
      <PageTitle
        title="Neraca massa"
        description="Stok awal + masuk − produk keluar − residu keluar − susut − stok akhir. Hanya catatan tervalidasi; selisih tidak pernah ditutup otomatis."
      />
      <Suspense fallback={<FacilityCardsSkeleton />}>
        <Neraca searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const signed = (dag: number) =>
  `${dag < 0 ? "−" : ""}${formatKg(Math.abs(dag))}`;

async function Neraca({
  searchParams,
}: {
  searchParams: PageProps<"/app/neraca">["searchParams"];
}) {
  const { user, facilities } = await requireViewer("/app/neraca");
  const params = await searchParams;
  const period = parsePeriod(
    params.periode as string | undefined,
    params.tanggal as string | undefined,
  );
  const facilityId =
    facilities.find((f) => f.id === params.tps)?.id ?? facilities[0].id;
  const b = await computeBalance(db, facilityId, period);
  const f = b.flows;
  const canValidate =
    user.isAdmin ||
    user.memberships.some(
      (m) => m.facilityId === facilityId && m.role === "penanggung_jawab",
    );

  return (
    <div className="flex flex-col gap-6">
      <PeriodNav
        path="/app/neraca"
        period={period}
        facilities={facilities}
        facilityId={facilityId}
      />

      {b.selisih === null ? (
        <section
          data-testid="balance-missing"
          className="flex items-start gap-4 rounded-md border-3 border-ink bg-secondary p-5 shadow-brutal"
        >
          <ClipboardX aria-hidden className="mt-1 size-8 shrink-0" />
          <div>
            <h2 className="text-xl">
              Tidak dapat dihitung — stok fisik belum dicatat
            </h2>
            <p className="mt-1">
              Neraca butuh stok opname tervalidasi di awal periode
              {b.opening ? " (ada" : " (belum ada"}) dan di akhir periode
              {b.closing ? " (ada" : " (belum ada"}). Sistem tidak menebak.
            </p>
            <p className="mt-1 text-sm">
              Catat stok opname pada Senin pagi (mingguan) atau tanggal 1
              (bulanan), lalu validasi.
            </p>
          </div>
        </section>
      ) : (
        <section
          data-testid="balance-result"
          className={cn(
            "flex items-start gap-4 rounded-md border-3 border-ink p-5 shadow-brutal",
            b.selisih === 0 ? "bg-primary" : "bg-secondary",
          )}
        >
          {b.selisih === 0 ? (
            <CheckCircle2 aria-hidden className="mt-1 size-8 shrink-0" />
          ) : (
            <AlertTriangle aria-hidden className="mt-1 size-8 shrink-0" />
          )}
          <div>
            <p className="font-heading text-lg font-bold">
              {b.selisih === 0
                ? "Neraca seimbang"
                : "Selisih belum terjelaskan"}
            </p>
            <p
              data-testid="balance-selisih"
              className="font-mono text-4xl font-bold"
            >
              {signed(b.selisih)} kg
            </p>
            {b.selisih !== 0 && (
              <p className="mt-1 text-sm">
                {b.selisih > 0
                  ? "Ada massa yang tidak tercatat keluar. Periksa penyaluran, residu, atau susut yang belum dicatat/divalidasi."
                  : "Stok akhir lebih besar dari catatan. Periksa penerimaan yang belum dicatat atau stok opname."}
              </p>
            )}
          </div>
        </section>
      )}

      <section className="rounded-md border-3 border-ink bg-card p-5 shadow-brutal">
        <h2 className="text-xl">Rincian</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {b.window.framedByCounts
            ? `Dihitung antara stok opname ${formatDateTime(b.window.from)} dan ${formatDateTime(b.window.to)} WIB.`
            : "Aliran dihitung untuk periode kalender; stok fisik belum lengkap."}
        </p>
        <table className="mt-4 w-full border-collapse text-sm">
          <tbody className="[&_td]:border-b-2 [&_td]:border-ink/10 [&_td]:py-2">
            <Row
              sign=""
              label="Stok awal fisik"
              sub={b.opening ? formatDateTime(b.opening.at) : "belum ada"}
              value={b.opening?.totalDag ?? null}
            />
            <Row
              sign="+"
              label="Masuk (penerimaan)"
              sub={`ditimbang ${formatKg(f.masukDitimbang)} · perkiraan ${formatKg(f.masukPerkiraan)}`}
              value={f.masuk}
            />
            <Row
              sign="−"
              label="Produk keluar (penyaluran)"
              value={f.produkKeluar}
            />
            <Row
              sign="−"
              label="Residu keluar (ke TPA)"
              value={f.residuKeluar}
            />
            <Row
              sign="−"
              label="Susut tercatat"
              sub={`dari batch ${formatKg(f.susutBatch)} · lainnya ${formatKg(f.susutLain)}`}
              value={f.susut}
            />
            <Row
              sign="−"
              label="Stok akhir fisik"
              sub={b.closing ? formatDateTime(b.closing.at) : "belum ada"}
              value={b.closing?.totalDag ?? null}
            />
            <tr className="font-bold">
              <td className="w-6 font-mono">=</td>
              <td>Selisih</td>
              <td className="text-right font-mono text-base">
                {b.selisih === null ? "—" : `${signed(b.selisih)} kg`}
              </td>
            </tr>
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted-foreground">
          Perpindahan internal tidak dihitung sebagai keluar: bahan masuk batch{" "}
          {formatKg(f.batchInput)} kg, hasil batch produk{" "}
          {formatKg(f.batchProduk)} kg dan residu {formatKg(f.batchResidu)} kg.
        </p>
      </section>

      {b.book && (
        <section className="rounded-md border-3 border-ink bg-card p-5 shadow-brutal">
          <h2 className="text-xl">Stok buku vs stok fisik</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Stok buku = stok awal per kelompok + perpindahan tercatat. Membantu
            mencari asal selisih.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[28rem] border-collapse text-sm">
              <thead>
                <tr className="border-b-3 border-ink text-left">
                  <th className="py-2">Kelompok</th>
                  <th className="py-2 text-right">Buku</th>
                  <th className="py-2 text-right">Fisik</th>
                  <th className="py-2 text-right">Beda</th>
                </tr>
              </thead>
              <tbody className="[&_td]:border-b-2 [&_td]:border-ink/10 [&_td]:py-2">
                {STOCK_BUCKETS.map((bucket) => {
                  const book = b.book?.[bucket] ?? 0;
                  const physical = b.closing?.byBucket[bucket];
                  const diff = physical === undefined ? null : book - physical;
                  return (
                    <tr key={bucket}>
                      <td>{BUCKET_LABEL[bucket]}</td>
                      <td className="text-right font-mono">{signed(book)}</td>
                      <td className="text-right font-mono">
                        {physical === undefined ? "—" : formatKg(physical)}
                      </td>
                      <td
                        className={cn(
                          "text-right font-mono",
                          diff ? "font-bold text-destructive-text" : "",
                        )}
                      >
                        {diff === null ? "—" : signed(diff)}
                      </td>
                    </tr>
                  );
                })}
                {f.susutLain > 0 && (
                  <tr>
                    <td colSpan={4} className="text-xs text-muted-foreground">
                      Susut di luar batch ({formatKg(f.susutLain)} kg) tidak
                      diketahui kelompoknya; hanya mengurangi total.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {b.pending.length > 0 && (
        <section
          data-testid="balance-pending"
          className="rounded-md border-2 border-dashed border-ink p-5"
        >
          <h2 className="text-lg">Belum dihitung: menunggu validasi</h2>
          <ul className="mt-2 grid gap-1 text-sm">
            {b.pending.map((p) => (
              <li key={p.type}>
                {RECORD_LABEL[p.type]}: {p.count} catatan
                {p.dag > 0 && ` · ${formatKg(p.dag)} kg`}
              </li>
            ))}
          </ul>
          {canValidate && (
            <Link
              href="/app/validasi"
              className="mt-3 inline-block font-bold underline decoration-2 underline-offset-4"
            >
              Buka Validasi
            </Link>
          )}
        </section>
      )}
    </div>
  );
}

function Row({
  sign,
  label,
  sub,
  value,
}: {
  sign: string;
  label: string;
  sub?: string;
  value: number | null;
}) {
  return (
    <tr>
      <td className="w-6 font-mono font-bold">{sign}</td>
      <td>
        {label}
        {sub && (
          <span className="block text-xs text-muted-foreground">{sub}</span>
        )}
      </td>
      <td className="text-right font-mono">
        {value === null ? "—" : `${formatKg(value)} kg`}
      </td>
    </tr>
  );
}

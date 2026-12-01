import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import QRCode from "qrcode";
import { Suspense } from "react";
import { LogoMark } from "@/components/brand/logo";
import { PrintButton } from "@/components/reports/print-button";
import { Skeleton } from "@/components/ui/skeleton";
import { areaSlug, WEEKDAY_LABEL } from "@/lib/schedule";
import { publicSchedule, type ScheduleRow } from "@/server/public-data";

export const metadata: Metadata = {
  title: "Poster jadwal",
  description:
    "Poster A4 per wilayah dengan kode QR ke jadwal dan panduan pilah.",
  robots: { index: false },
};

// QR posters (FK11): one A4 page per service area, to stick up at the RW post,
// mosque or shop. QR codes point at this site's /jadwal (that area) and
// /panduan, so residents who never type a URL still find them.

export default function PosterPage({
  searchParams,
}: PageProps<"/jadwal/poster">) {
  return (
    <Suspense fallback={<Skeleton className="m-8 h-[80vh]" />}>
      <Posters searchParams={searchParams} />
    </Suspense>
  );
}

async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ??
    (/^(localhost|127\.|10\.|192\.168\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

const qr = (url: string) =>
  QRCode.toString(url, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#0b0b0b", light: "#ffffff" },
  });

async function Posters({
  searchParams,
}: {
  searchParams: PageProps<"/jadwal/poster">["searchParams"];
}) {
  await connection();
  const params = await searchParams;
  const only = typeof params.wilayah === "string" ? params.wilayah : null;
  const tps = typeof params.tps === "string" ? params.tps : null;
  const rows = await publicSchedule().catch(() => [] as ScheduleRow[]);
  const origin = await siteOrigin();

  const areas = new Map<
    string,
    { facilityId: string; facility: string; area: string; slots: ScheduleRow[] }
  >();
  for (const r of rows) {
    if (tps && r.facilityId !== tps) continue;
    const key = areaSlug(r.facility, r.area);
    const entry = areas.get(key) ?? {
      facilityId: r.facilityId,
      facility: r.facility,
      area: r.area,
      slots: [],
    };
    entry.slots.push(r);
    areas.set(key, entry);
  }
  const list = [...areas].filter(([key]) => !only || key === only);
  const guideQr = await qr(`${origin}/panduan`);
  const posters = await Promise.all(
    list.map(async ([key, a]) => {
      // Opens /jadwal on this TPS 3R, scrolled to this area.
      const url = `${origin}/jadwal?tps=${a.facilityId}#${key}`;
      return { key, ...a, url, scheduleQr: await qr(url) };
    }),
  );

  return (
    <main className="min-h-full bg-muted print:bg-white">
      <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 py-6 print:hidden">
        <div>
          <Link href="/jadwal" className="text-sm font-bold underline">
            ← Jadwal layanan
          </Link>
          <h1 className="mt-2 text-3xl">Poster QR per wilayah</h1>
          <p className="text-muted-foreground">
            {posters.length} poster, satu halaman A4 per wilayah. Tempel di pos
            RW, masjid, atau warung.
          </p>
        </div>
        <PrintButton />
      </div>

      {posters.length === 0 && (
        <p className="mx-auto max-w-[210mm] px-4 pb-10">
          Belum ada jadwal aktif. PJ mengatur jadwal di Data master → Jadwal.
        </p>
      )}

      <div className="flex flex-col items-center gap-8 px-4 pb-10 print:gap-0 print:p-0">
        {posters.map((p) => (
          <article
            key={p.key}
            data-testid="poster"
            className="flex aspect-[210/297] w-full max-w-[210mm] break-after-page flex-col overflow-hidden border-3 border-ink bg-white shadow-brutal-lg print:aspect-auto print:h-[273mm] print:max-w-none print:shadow-none"
          >
            <header className="flex items-center gap-3 border-b-3 border-ink bg-primary px-[6%] py-[3%]">
              <LogoMark size={56} />
              <div>
                <p className="font-heading text-2xl font-bold">SiPilah 3R</p>
                <p className="text-sm">{p.facility}</p>
              </div>
            </header>

            <div className="flex flex-1 flex-col gap-[4%] px-[6%] py-[5%]">
              <div>
                <p className="text-lg font-bold">Jadwal ambil sampah</p>
                <h2 className="mt-1 text-6xl leading-none">{p.area}</h2>
              </div>

              <ul className="flex flex-col gap-2">
                {p.slots.map((s) => (
                  <li
                    key={`${s.weekday}-${s.start}`}
                    className="flex items-baseline justify-between gap-4 border-b-3 border-ink pb-2"
                  >
                    <span className="font-heading text-4xl font-bold">
                      {WEEKDAY_LABEL[s.weekday]}
                    </span>
                    <span className="font-mono text-3xl font-bold whitespace-nowrap">
                      {s.start}–{s.end}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="rounded-md border-3 border-ink bg-secondary p-4">
                <p className="font-heading text-xl font-bold">
                  Pilah dulu sebelum diambil
                </p>
                <div className="mt-2 flex flex-wrap gap-2 text-sm font-bold">
                  <span className="border-2 border-ink bg-cat-organik px-2 py-0.5">
                    Organik
                  </span>
                  <span className="border-2 border-ink bg-cat-plastik px-2 py-0.5">
                    Plastik
                  </span>
                  <span className="border-2 border-ink bg-cat-kertas px-2 py-0.5">
                    Kertas
                  </span>
                  <span className="border-2 border-ink bg-cat-logam px-2 py-0.5">
                    Logam
                  </span>
                  <span className="border-2 border-ink bg-cat-kaca px-2 py-0.5">
                    Kaca
                  </span>
                  <span className="border-2 border-ink bg-cat-residu px-2 py-0.5">
                    Residu
                  </span>
                  <span className="border-2 border-ink bg-cat-b3 px-2 py-0.5">
                    B3 terpisah
                  </span>
                </div>
              </div>

              <div className="mt-auto grid grid-cols-2 gap-6">
                <QrBlock
                  svg={p.scheduleQr}
                  title="Jadwal terbaru"
                  url={p.url}
                />
                <QrBlock
                  svg={guideQr}
                  title="Panduan pilah"
                  url={`${origin}/panduan`}
                />
              </div>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}

function QrBlock({
  svg,
  title,
  url,
}: {
  svg: string;
  title: string;
  url: string;
}) {
  return (
    <figure className="flex flex-col items-center gap-2 text-center">
      <div
        className="aspect-square w-full max-w-[52mm] border-3 border-ink bg-white p-2 [&_svg]:h-full [&_svg]:w-full"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG generated by the qrcode library from our own URL
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <figcaption>
        <span className="block font-heading text-lg font-bold">{title}</span>
        <span className="block font-mono text-[10px] break-all">{url}</span>
      </figcaption>
    </figure>
  );
}

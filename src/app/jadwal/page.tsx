import { Clock, QrCode } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PublicShell, PublicTitle } from "@/components/public/public-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { areaSlug, WEEKDAY_LABEL } from "@/lib/schedule";
import { publicSchedule, type ScheduleRow } from "@/server/public-data";

export const metadata: Metadata = {
  title: "Jadwal layanan",
  description: "Hari dan jam pengambilan sampah per wilayah (RT/RW) TPS 3R.",
};

export default function JadwalPage() {
  return (
    <PublicShell active="/jadwal">
      <PublicTitle
        title="Jadwal layanan"
        description="Kapan sampah di wilayahmu diambil. Siapkan sampah yang sudah dipilah sebelum jam layanan."
      />
      <Link
        href="/jadwal/poster"
        className="inline-flex w-fit items-center gap-2 rounded-md border-2 border-ink bg-card px-3 py-2 text-sm font-bold shadow-brutal-sm hover:bg-muted"
      >
        <QrCode aria-hidden className="size-4" /> Cetak poster QR per wilayah
      </Link>
      <Suspense fallback={<Skeleton className="h-72" />}>
        <Schedule />
      </Suspense>
    </PublicShell>
  );
}

async function Schedule() {
  await connection(); // request time only: never read the database at build
  const rows = await publicSchedule();
  if (rows.length === 0) {
    return (
      <p className="rounded-md border-2 border-dashed border-ink/40 p-6 text-center text-muted-foreground">
        Jadwal belum diumumkan. Tanyakan ke petugas TPS 3R di wilayahmu.
      </p>
    );
  }

  const byFacility = new Map<string, Map<string, ScheduleRow[]>>();
  for (const r of rows) {
    const areas =
      byFacility.get(r.facility) ?? new Map<string, ScheduleRow[]>();
    areas.set(r.area, [...(areas.get(r.area) ?? []), r]);
    byFacility.set(r.facility, areas);
  }

  return (
    <div className="flex flex-col gap-8">
      {[...byFacility].map(([facility, areas]) => (
        <section key={facility} className="flex flex-col gap-3">
          <h2 className="text-2xl">{facility}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[...areas].map(([area, slots]) => (
              <li
                key={area}
                id={areaSlug(facility, area)}
                data-testid="schedule-area"
                className="scroll-mt-28 rounded-md border-3 border-ink bg-card p-4 shadow-brutal target:bg-secondary"
              >
                <p className="font-heading text-xl font-bold">{area}</p>
                <ul className="mt-2 flex flex-col gap-1">
                  {slots.map((s) => (
                    <li
                      key={`${s.weekday}-${s.start}`}
                      className="flex items-center gap-2 text-lg"
                    >
                      <Clock aria-hidden className="size-4 shrink-0" />
                      <span className="w-20 font-bold">
                        {WEEKDAY_LABEL[s.weekday]}
                      </span>
                      <span className="font-mono">
                        {s.start}–{s.end}
                      </span>
                    </li>
                  ))}
                </ul>
                {slots.some((s) => s.note) && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {slots
                      .map((s) => s.note)
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

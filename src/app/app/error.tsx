"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

// Error boundary for the signed-in app. Keeps the navigation usable and says
// plainly that records saved on the device are safe (they live in IndexedDB,
// not in this page).
export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section
      role="alert"
      className="mx-auto mt-6 w-full max-w-lg rounded-md border-3 border-ink bg-card p-6 shadow-brutal-lg"
    >
      <p className="inline-block border-2 border-ink bg-destructive px-2 py-0.5 font-mono text-sm font-bold">
        Galat
      </p>
      <h1 className="mt-4 text-2xl">Halaman ini gagal dimuat</h1>
      <p className="mt-2 text-muted-foreground">
        Catatan yang sudah tersimpan di perangkat tetap aman dan akan terkirim
        saat sinkron. Coba muat ulang; jika terus terjadi, laporkan ke tim
        teknis.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button onClick={() => retry()}>Coba lagi</Button>
        <Button asChild variant="outline">
          <Link href="/app/antrean">Lihat antrean</Link>
        </Button>
      </div>
    </section>
  );
}

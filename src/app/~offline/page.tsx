import { WifiOff } from "lucide-react";
import type { Metadata } from "next";
import { ReloadButton } from "@/components/pwa/reload-button";

export const metadata: Metadata = { title: "Offline" };

// Served by the service worker when a page isn't cached and there's no signal.
export default function OfflinePage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-md border-3 border-ink bg-secondary p-8 shadow-brutal-lg">
        <WifiOff aria-hidden className="size-10" />
        <h1 className="mt-4 text-3xl">Sedang offline</h1>
        <p className="mt-2">
          Halaman ini belum tersimpan di perangkat. Halaman pencatatan yang
          pernah dibuka tetap bisa dipakai tanpa sinyal.
        </p>
        <ReloadButton />
      </section>
    </main>
  );
}

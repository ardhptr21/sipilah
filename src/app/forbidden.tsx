import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-md border-3 border-ink bg-card p-8 shadow-brutal-lg">
        <p className="inline-block border-2 border-ink bg-destructive px-2 py-0.5 font-mono text-sm font-bold">
          403
        </p>
        <h1 className="mt-4 text-3xl">Akses ditolak</h1>
        <p className="mt-2 text-muted-foreground">
          Akun Anda tidak punya izin untuk halaman ini. Jika ini keliru, hubungi
          admin atau penanggung jawab TPS 3R.
        </p>
        <Button asChild className="mt-6">
          <Link href="/app">Kembali ke beranda</Link>
        </Button>
      </section>
    </main>
  );
}

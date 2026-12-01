import Link from "next/link";
import { Button } from "@/components/ui/button";

// Also shown for records of a facility the user has no access to, so a direct
// URL does not reveal whether the record exists (PRD NFK03 #10).
export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-md border-3 border-ink bg-card p-8 shadow-brutal-lg">
        <p className="inline-block border-2 border-ink bg-accent px-2 py-0.5 font-mono text-sm font-bold">
          404
        </p>
        <h1 className="mt-4 text-3xl">Halaman tidak ditemukan</h1>
        <p className="mt-2 text-muted-foreground">
          Alamatnya salah, atau datanya tidak tersedia untuk akun Anda.
        </p>
        <Button asChild className="mt-6">
          <Link href="/">Kembali ke beranda</Link>
        </Button>
      </section>
    </main>
  );
}

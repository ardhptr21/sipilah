import { cn } from "cn";
import { LogIn } from "lucide-react";
import Link from "next/link";
import { LogoLink } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

// Header and footer shared by every public page (landing, /panduan, /jadwal,
// /hasil), so residents always see the same navigation.

const NAV = [
  { href: "/panduan", label: "Panduan" },
  { href: "/jadwal", label: "Jadwal" },
  { href: "/hasil", label: "Hasil" },
  { href: "/#cara-kerja", label: "Cara kerja" },
  { href: "/#fitur", label: "Fitur" },
];

export function SiteHeader({ active }: { active?: string }) {
  const item = (href: string, label: string, mobile: boolean) => {
    const current = active === href;
    return (
      <Link
        key={href}
        href={href}
        aria-current={current ? "page" : undefined}
        className={cn(
          "rounded-md border-2 font-heading text-sm font-bold",
          mobile ? "shrink-0 px-3 py-1" : "px-3 py-1.5",
          current
            ? "border-ink bg-secondary"
            : mobile
              ? "border-ink bg-white"
              : "border-transparent hover:border-ink",
        )}
      >
        {label}
      </Link>
    );
  };
  return (
    <header className="sticky top-0 z-30 border-b-3 border-ink bg-card print:hidden">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <LogoLink />
        <nav
          aria-label="Menu utama"
          className="hidden items-center gap-1 md:flex"
        >
          {NAV.map((n) => item(n.href, n.label, false))}
        </nav>
        <Button asChild size="sm">
          <Link href="/masuk">
            <LogIn aria-hidden /> Masuk
          </Link>
        </Button>
      </div>
      {/* Phones: the same links, scrollable in one row. */}
      <nav
        aria-label="Menu utama (ponsel)"
        className="flex gap-1 overflow-x-auto border-t-2 border-ink px-3 py-2 [scrollbar-width:none] md:hidden"
      >
        {NAV.map((n) => item(n.href, n.label, true))}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t-3 border-ink bg-card print:hidden">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-3 lg:col-span-2">
          <LogoLink />
          <p className="max-w-sm text-sm text-muted-foreground">
            Pencatatan dan pemantauan aliran sampah TPS 3R di Kota Semarang.
            Proyek akhir mata kuliah Smart City, Kelompok 26.
          </p>
        </div>
        <nav aria-label="Untuk warga" className="flex flex-col gap-2 text-sm">
          <p className="font-heading font-bold">Untuk warga</p>
          <Link href="/panduan" className="hover:underline">
            Panduan pilah
          </Link>
          <Link href="/jadwal" className="hover:underline">
            Jadwal layanan
          </Link>
          <Link href="/hasil" className="hover:underline">
            Hasil TPS 3R
          </Link>
        </nav>
        <nav
          aria-label="Untuk pengelola"
          className="flex flex-col gap-2 text-sm"
        >
          <p className="font-heading font-bold">Untuk pengelola</p>
          <Link href="/masuk" className="hover:underline">
            Masuk petugas
          </Link>
          <Link href="/#cara-kerja" className="hover:underline">
            Cara kerja
          </Link>
          <Link href="/#fitur" className="hover:underline">
            Fitur
          </Link>
        </nav>
      </div>
      <p className="border-t-2 border-ink px-4 py-4 text-center text-xs text-muted-foreground">
        Data publik berupa angka agregat yang sudah divalidasi, tanpa data
        pribadi warga.
      </p>
    </footer>
  );
}

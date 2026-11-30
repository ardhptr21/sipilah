import { LogIn, Trash2 } from "lucide-react";
import Link from "next/link";

// Shell for public pages (PRD FK11): light, readable on low-end phones, no login.

const NAV = [
  { href: "/panduan", label: "Panduan" },
  { href: "/jadwal", label: "Jadwal" },
  { href: "/hasil", label: "Hasil" },
];

export function PublicShell({
  active,
  children,
}: {
  active?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b-3 border-ink bg-card">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link
            href="/"
            className="flex items-center gap-2"
            aria-label="SiPilah 3R, beranda"
          >
            <span className="grid size-9 place-items-center rounded-md border-2 border-ink bg-primary">
              <Trash2 aria-hidden className="size-5" />
            </span>
            <span className="font-heading text-lg font-bold">SiPilah 3R</span>
          </Link>
          <nav aria-label="Informasi warga" className="flex items-center gap-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active === item.href ? "page" : undefined}
                className={`rounded-md border-2 px-3 py-1.5 font-heading text-sm font-bold ${
                  active === item.href
                    ? "border-ink bg-secondary"
                    : "border-transparent hover:border-ink"
                }`}
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/masuk"
              aria-label="Masuk petugas"
              className="ml-1 grid size-9 place-items-center rounded-md border-2 border-ink bg-white hover:bg-muted"
            >
              <LogIn aria-hidden className="size-4" />
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8">
        {children}
      </main>
      <footer className="border-t-3 border-ink bg-card">
        <p className="mx-auto max-w-5xl px-4 py-4 text-sm text-muted-foreground">
          SiPilah 3R · Kota Semarang. Data agregat, tanpa data pribadi warga.
        </p>
      </footer>
    </div>
  );
}

export function PublicTitle({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-4xl md:text-5xl">{title}</h1>
      <p className="max-w-2xl text-lg text-muted-foreground">{description}</p>
    </div>
  );
}

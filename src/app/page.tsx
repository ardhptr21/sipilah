import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Camera,
  Database,
  FileSpreadsheet,
  History,
  Leaf,
  LogIn,
  Recycle,
  Scale,
  ShieldCheck,
  Sigma,
  Trash2,
  WifiOff,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { GUIDE } from "@/content/panduan";
import { formatPercent, residueRatio } from "@/lib/balance";
import { WEEKDAY_LABEL } from "@/lib/schedule";
import { formatKg } from "@/lib/weight";
import { publicResults, publicSchedule } from "@/server/public-data";

// Public home (PRD FK11 + product page). Static sections prerender; the two
// live blocks (this month's results, today's collection schedule) stream in
// from cached aggregates and never touch the database at build time.

export const metadata: Metadata = {
  title: { absolute: "SiPilah 3R · Pencatatan sampah TPS 3R Kota Semarang" },
  description:
    "Panduan memilah, jadwal layanan, dan hasil bulanan TPS 3R untuk warga. Pencatatan aliran sampah yang tetap jalan tanpa sinyal untuk petugas.",
};

const NAV = [
  { href: "/panduan", label: "Panduan" },
  { href: "/jadwal", label: "Jadwal" },
  { href: "/hasil", label: "Hasil" },
  { href: "#cara-kerja", label: "Cara kerja" },
  { href: "#fitur", label: "Fitur" },
];

const STEPS = [
  {
    title: "Warga memilah",
    text: "Sampah dipisah di rumah sesuai panduan, lalu diambil sesuai jadwal wilayah.",
    color: "bg-cat-organik",
    icon: Leaf,
  },
  {
    title: "Petugas menimbang",
    text: "Setiap muatan ditimbang dan dicatat di HP, tetap jalan walau sinyal hilang.",
    color: "bg-secondary",
    icon: Scale,
  },
  {
    title: "PJ memvalidasi",
    text: "Penanggung jawab memeriksa catatan, menolak yang keliru, dan memutuskan koreksi.",
    color: "bg-accent",
    icon: BadgeCheck,
  },
  {
    title: "Hasil dibuka",
    text: "Angka tervalidasi jadi laporan untuk DLH dan ringkasan bulanan untuk warga.",
    color: "bg-cat-b3",
    icon: Recycle,
  },
];

const FEATURES = [
  {
    icon: WifiOff,
    title: "Jalan tanpa sinyal",
    text: "Catatan tersimpan di HP dan terkirim sendiri saat ada koneksi. Tidak ada yang dobel walau dikirim ulang.",
  },
  {
    icon: Scale,
    title: "Seluruh aliran sampah",
    text: "Terima, olah per batch, salurkan ke pengepul, residu ke TPA, stok opname, dan susut.",
  },
  {
    icon: Sigma,
    title: "Neraca massa",
    text: "Stok awal + masuk − keluar dibandingkan stok fisik. Selisihnya kelihatan, bukan ditebak.",
  },
  {
    icon: Camera,
    title: "Bukti foto",
    text: "Foto serah terima dan residu dikompres di HP, disimpan privat, hanya bisa dibuka yang berhak.",
  },
  {
    icon: AlertTriangle,
    title: "Kendala tertangani",
    text: "Mesin rusak atau armada telat dilaporkan, diberi penanggung jawab, dan ditutup dengan tindakan.",
  },
  {
    icon: History,
    title: "Jejak audit",
    text: "Setiap perubahan tercatat: siapa, kapan, sebelum dan sesudah. Tidak bisa dihapus siapa pun.",
  },
  {
    icon: FileSpreadsheet,
    title: "Laporan siap kirim",
    text: "Ringkasan mingguan dan bulanan, tren, dan CSV yang angkanya sama persis dengan dasbor.",
  },
  {
    icon: Database,
    title: "Atur sendiri",
    text: "Kategori, wadah, wilayah, mitra, jadwal, dan hari tutup diatur PJ tanpa bantuan teknisi.",
  },
];

const ROLES = [
  {
    name: "Petugas",
    text: "Mencatat di lapangan dari HP.",
    color: "bg-primary",
  },
  {
    name: "Penanggung jawab",
    text: "Validasi, kendala, data master.",
    color: "bg-secondary",
  },
  {
    name: "Pemantau DLH",
    text: "Memantau angka dan laporan, hanya baca.",
    color: "bg-accent",
  },
  {
    name: "Admin",
    text: "Membuat akun dan mengatur TPS 3R.",
    color: "bg-destructive",
  },
  {
    name: "Warga",
    text: "Panduan, jadwal, dan hasil. Tanpa login.",
    color: "bg-cat-b3",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <ForResidents />
        <HowItWorks />
        <Features />
        <Roles />
        <Trust />
        <ClosingCta />
      </main>
      <SiteFooter />
    </div>
  );
}

function Logo() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2"
      aria-label="SiPilah 3R, beranda"
    >
      <span className="grid size-10 place-items-center rounded-md border-3 border-ink bg-primary shadow-brutal-sm">
        <Trash2 aria-hidden className="size-5" />
      </span>
      <span className="font-heading text-xl font-bold">SiPilah 3R</span>
    </Link>
  );
}

function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b-3 border-ink bg-card">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Logo />
        <nav
          aria-label="Menu utama"
          className="hidden items-center gap-1 md:flex"
        >
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-md border-2 border-transparent px-3 py-1.5 font-heading text-sm font-bold hover:border-ink"
            >
              {item.label}
            </Link>
          ))}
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
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="shrink-0 rounded-md border-2 border-ink bg-white px-3 py-1 font-heading text-sm font-bold"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section className="border-b-3 border-ink bg-primary">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 md:py-20 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <p className="inline-flex w-fit items-center gap-2 rounded-md border-2 border-ink bg-card px-3 py-1 text-sm font-bold">
            <span
              aria-hidden
              className="size-2.5 rounded-full border border-ink bg-secondary"
            />
            Kota Semarang · uji coba TPS 3R
          </p>
          <h1 className="text-5xl leading-[0.95] md:text-6xl xl:text-7xl">
            Setiap kilo tercatat.
            <br />
            Lebih sedikit ke TPA.
          </h1>
          <p className="max-w-xl text-lg md:text-xl">
            SiPilah 3R mencatat sampah dari rumah warga sampai TPS 3R: berapa
            yang masuk, jadi kompos atau dijual, dan berapa yang masih harus ke
            TPA Jatibarang. Petugas tetap bisa mencatat walau sinyal hilang.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" variant="secondary">
              <Link href="/panduan">
                <Leaf aria-hidden /> Cara memilah
              </Link>
            </Button>
            <Button asChild size="lg" variant="neutral">
              <Link href="/hasil">
                <Recycle aria-hidden /> Lihat hasil
              </Link>
            </Button>
          </div>
          <ul
            aria-label="Kategori sampah"
            className="flex flex-wrap gap-2 pt-2"
          >
            {GUIDE.map((g) => (
              <li key={g.slug}>
                <Link
                  href={`/panduan/${g.slug}`}
                  className={`inline-block rounded-md border-2 border-ink px-2.5 py-1 text-sm font-bold shadow-brutal-sm bg-${g.colorToken}`}
                >
                  {g.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <Suspense fallback={<Skeleton className="h-96 border-3 border-ink" />}>
          <MonthPanel />
        </Suspense>
      </div>
    </section>
  );
}

/** This month's validated totals across active facilities (live, cached 1 h). */
async function MonthPanel() {
  await connection();
  // The home page must stay up even if the database is briefly unreachable.
  const result = await publicResults().catch(() => null);
  if (!result) return <Unavailable what="Hasil bulan ini" />;
  const { facilities } = result;
  const months = facilities.map((f) => f.months[0]).filter(Boolean);
  const label = months[0]?.label ?? "Bulan ini";
  const sum = (k: "masukDag" | "produkDag" | "residuDag") =>
    months.reduce((s, m) => s + m[k], 0);
  const masuk = sum("masukDag");
  const produk = sum("produkDag");
  const residu = sum("residuDag");
  const days = Math.max(0, ...months.map((m) => m.days));
  const ratio = residueRatio(residu, masuk);
  const scale = Math.max(masuk, produk + residu, 1);
  const pct = (v: number) => `${Math.max((v / scale) * 100, v > 0 ? 2 : 0)}%`;

  return (
    <section
      aria-label={`Hasil ${label}`}
      className="rounded-md border-3 border-ink bg-card p-6 shadow-brutal-lg"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-2xl">{label}</h2>
        <p className="font-mono text-xs">
          {facilities.length} TPS 3R · {days} hari operasional
        </p>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Dari catatan yang sudah divalidasi. Diperbarui tiap jam.
      </p>

      <p className="mt-6 text-sm font-bold">Sampah diterima</p>
      <p className="font-heading text-5xl leading-none font-bold md:text-6xl">
        {formatKg(masuk)}
        <span className="ml-2 text-2xl">kg</span>
      </p>

      {produk + residu > 0 ? (
        <div
          aria-hidden
          className="mt-5 flex h-8 overflow-hidden rounded-md border-3 border-ink bg-muted"
        >
          <span className="h-full bg-primary" style={{ width: pct(produk) }} />
          <span
            className="h-full border-l-2 border-ink bg-destructive"
            style={{ width: pct(residu) }}
          />
        </div>
      ) : (
        <p className="mt-5 rounded-md border-2 border-dashed border-ink px-3 py-2 text-sm">
          Belum ada produk atau residu tervalidasi bulan ini.
        </p>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-md border-2 border-ink p-3">
          <dt className="flex items-center gap-2 text-sm font-bold">
            <span className="size-3 rounded-sm border-2 border-ink bg-primary" />
            Jadi produk
          </dt>
          <dd className="font-heading text-2xl font-bold">
            {formatKg(produk)} kg
          </dd>
        </div>
        <div className="rounded-md border-2 border-ink p-3">
          <dt className="flex items-center gap-2 text-sm font-bold">
            <span className="size-3 rounded-sm border-2 border-ink bg-destructive" />
            Residu ke TPA
          </dt>
          <dd className="font-heading text-2xl font-bold">
            {formatKg(residu)} kg
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t-2 border-ink pt-4">
        <p className="text-sm">
          Rasio residu{" "}
          <strong className="font-heading text-lg">
            {ratio === null ? "—" : formatPercent(ratio)}
          </strong>
          <span className="block text-xs text-muted-foreground">
            Makin kecil, makin sedikit yang ke TPA.
          </span>
        </p>
        <Link
          href="/hasil"
          className="inline-flex items-center gap-1 font-bold underline decoration-2 underline-offset-4"
        >
          Rincian per TPS 3R <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      {masuk === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          Belum ada catatan tervalidasi bulan ini.
        </p>
      )}
    </section>
  );
}

function Unavailable({ what }: { what: string }) {
  return (
    <section className="rounded-md border-3 border-ink bg-card p-6 shadow-brutal-lg">
      <h2 className="text-2xl">{what}</h2>
      <p className="mt-2 text-muted-foreground">
        Data sedang tidak bisa dimuat. Coba muat ulang sebentar lagi.
      </p>
      <Link
        href="/hasil"
        className="mt-4 inline-flex items-center gap-1 font-bold underline decoration-2 underline-offset-4"
      >
        Halaman hasil <ArrowRight aria-hidden className="size-4" />
      </Link>
    </section>
  );
}

function SectionTitle({
  title,
  text,
  id,
}: {
  title: string;
  text: string;
  id?: string;
}) {
  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <h2 id={id} className="text-4xl md:text-5xl">
        {title}
      </h2>
      <p className="text-lg text-muted-foreground">{text}</p>
    </div>
  );
}

function ForResidents() {
  return (
    <section className="border-b-3 border-ink">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-14 md:py-20">
        <SectionTitle
          title="Untuk warga"
          text="Tidak perlu daftar atau masuk. Cukup buka dari HP."
        />
        <div className="grid gap-6 lg:grid-cols-3">
          <Link
            href="/panduan"
            className="group flex flex-col gap-4 rounded-md border-3 border-ink bg-card p-6 shadow-brutal transition-transform hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-brutal-sm motion-reduce:transition-none"
          >
            <span className="grid size-12 place-items-center rounded-md border-2 border-ink bg-cat-organik">
              <Leaf aria-hidden className="size-6" />
            </span>
            <h3 className="text-2xl">Panduan pilah</h3>
            <p className="text-muted-foreground">
              Tujuh kategori, masing-masing dengan contoh yang boleh dan tidak
              boleh masuk.
            </p>
            <div className="grid grid-cols-7 gap-1" aria-hidden>
              {GUIDE.map((g) => (
                <span
                  key={g.slug}
                  className={`h-3 rounded-sm border-2 border-ink bg-${g.colorToken}`}
                />
              ))}
            </div>
            <span className="mt-auto inline-flex items-center gap-1 font-bold group-hover:underline">
              Buka panduan <ArrowRight aria-hidden className="size-4" />
            </span>
          </Link>

          <div className="flex flex-col gap-4 rounded-md border-3 border-ink bg-card p-6 shadow-brutal">
            <span className="grid size-12 place-items-center rounded-md border-2 border-ink bg-secondary">
              <CalendarDays aria-hidden className="size-6" />
            </span>
            <h3 className="text-2xl">Jadwal hari ini</h3>
            <Suspense fallback={<Skeleton className="h-32" />}>
              <TodaySchedule />
            </Suspense>
            <Link
              href="/jadwal"
              className="mt-auto inline-flex items-center gap-1 font-bold hover:underline"
            >
              Semua jadwal <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>

          <Link
            href="/hasil"
            className="group flex flex-col gap-4 rounded-md border-3 border-ink bg-card p-6 shadow-brutal transition-transform hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-brutal-sm motion-reduce:transition-none"
          >
            <span className="grid size-12 place-items-center rounded-md border-2 border-ink bg-accent">
              <Recycle aria-hidden className="size-6" />
            </span>
            <h3 className="text-2xl">Hasil bulanan</h3>
            <p className="text-muted-foreground">
              Berapa yang diterima, jadi produk, dan masih ke TPA, tiga bulan
              terakhir per TPS 3R. Hanya angka total, tanpa nama.
            </p>
            <span className="mt-auto inline-flex items-center gap-1 font-bold group-hover:underline">
              Lihat hasil <ArrowRight aria-hidden className="size-4" />
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Collection slots for today (WIB), or the next day that has any. */
async function TodaySchedule() {
  await connection();
  const rows = await publicSchedule().catch(() => null);
  if (!rows) {
    return (
      <p className="text-muted-foreground">
        Jadwal sedang tidak bisa dimuat. Coba lagi sebentar.
      </p>
    );
  }
  if (rows.length === 0) {
    return (
      <p className="text-muted-foreground">Jadwal belum diatur pengelola.</p>
    );
  }
  const jsDay = new Date(Date.now() + 7 * 3_600_000).getUTCDay();
  const today = jsDay === 0 ? 7 : jsDay;
  let day = today;
  for (let i = 0; i < 7; i++) {
    const d = ((today - 1 + i) % 7) + 1;
    if (rows.some((r) => r.weekday === d)) {
      day = d;
      break;
    }
  }
  const slots = rows.filter((r) => r.weekday === day).slice(0, 4);
  return (
    <div>
      <p className="text-sm font-bold">
        {day === today ? "Hari ini" : "Berikutnya"}, {WEEKDAY_LABEL[day]}
      </p>
      <ul className="mt-2 flex flex-col gap-2">
        {slots.map((s) => (
          <li
            key={`${s.facility}-${s.area}-${s.start}`}
            className="flex items-baseline justify-between gap-3 border-b-2 border-dashed border-ink/30 pb-1.5"
          >
            <span className="font-bold">{s.area}</span>
            <span className="font-mono text-sm whitespace-nowrap">
              {s.start}–{s.end}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HowItWorks() {
  return (
    <section
      aria-labelledby="cara-kerja"
      className="scroll-mt-20 border-b-3 border-ink bg-secondary"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-14 md:py-20">
        <SectionTitle
          id="cara-kerja"
          title="Dari dapur sampai laporan"
          text="Empat langkah, satu catatan yang sama dipakai semua pihak."
        />
        <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className="relative flex flex-col gap-3 rounded-md border-3 border-ink bg-card p-5 shadow-brutal"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`grid size-12 place-items-center rounded-md border-2 border-ink ${s.color}`}
                >
                  <s.icon aria-hidden className="size-6" />
                </span>
                <span className="font-heading text-4xl font-bold text-ink/20">
                  {i + 1}
                </span>
              </div>
              <h3 className="text-xl">{s.title}</h3>
              <p className="text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section
      aria-labelledby="fitur"
      className="scroll-mt-20 border-b-3 border-ink"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-14 md:py-20">
        <SectionTitle
          id="fitur"
          title="Untuk pengelola TPS 3R"
          text="Dibuat untuk kerja di lapangan: tombol besar, bisa dengan sarung tangan, dan tidak bergantung sinyal."
        />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <li
              key={f.title}
              className="flex flex-col gap-2 rounded-md border-2 border-ink bg-card p-5"
            >
              <f.icon aria-hidden className="size-7" />
              <h3 className="text-lg">{f.title}</h3>
              <p className="text-sm text-muted-foreground">{f.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Roles() {
  return (
    <section className="border-b-3 border-ink bg-card">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-14 md:py-20">
        <SectionTitle
          title="Satu aplikasi, lima peran"
          text="Setiap orang hanya melihat dan mengubah yang menjadi bagiannya, per TPS 3R."
        />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {ROLES.map((r) => (
            <li
              key={r.name}
              className="flex flex-col gap-2 rounded-md border-3 border-ink p-4 shadow-brutal-sm"
            >
              <span
                className={`w-fit rounded-md border-2 border-ink px-2 py-0.5 font-heading text-sm font-bold ${r.color}`}
              >
                {r.name}
              </span>
              <p className="text-sm">{r.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Trust() {
  const points = [
    {
      icon: ShieldCheck,
      title: "Tanpa data pribadi warga",
      text: "Yang dicatat wilayah (RT/RW), bukan nama atau alamat rumah.",
    },
    {
      icon: BadgeCheck,
      title: "Angka yang sudah diperiksa",
      text: "Halaman publik dan laporan hanya memakai catatan yang divalidasi penanggung jawab.",
    },
    {
      icon: History,
      title: "Tidak bisa diubah diam-diam",
      text: "Koreksi lewat pengajuan dan persetujuan; jejaknya tersimpan permanen.",
    },
  ];
  return (
    <section className="border-b-3 border-ink">
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-14 md:grid-cols-3 md:py-16">
        {points.map((p) => (
          <div key={p.title} className="flex gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-md border-2 border-ink bg-primary">
              <p.icon aria-hidden className="size-6" />
            </span>
            <div>
              <h3 className="text-lg">{p.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{p.text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function ClosingCta() {
  return (
    <section className="bg-ink text-paper">
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-14 md:grid-cols-2 md:py-16">
        <div className="flex flex-col gap-4 rounded-md border-3 border-paper bg-primary p-6 text-ink">
          <h2 className="text-3xl">Petugas atau pengelola TPS 3R?</h2>
          <p>
            Masuk dengan akun dari admin. Setelah sekali masuk, aplikasi tetap
            bisa dipakai di lapangan tanpa sinyal.
          </p>
          <Button asChild variant="neutral" size="lg" className="w-fit">
            <Link href="/masuk">
              <LogIn aria-hidden /> Masuk ke aplikasi
            </Link>
          </Button>
        </div>
        <div className="flex flex-col gap-4 rounded-md border-3 border-paper bg-secondary p-6 text-ink">
          <h2 className="text-3xl">Warga?</h2>
          <p>
            Mulai dari memilah di dapur. Panduan singkat per kategori ada di
            sini, lengkap dengan jadwal pengambilan di wilayahmu.
          </p>
          <Button asChild variant="neutral" size="lg" className="w-fit">
            <Link href="/panduan">
              <Leaf aria-hidden /> Buka panduan pilah
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t-3 border-ink bg-card">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-3 lg:col-span-2">
          <Logo />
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
          <Link href="#cara-kerja" className="hover:underline">
            Cara kerja
          </Link>
          <Link href="#fitur" className="hover:underline">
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

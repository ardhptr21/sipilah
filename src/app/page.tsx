import { CalendarDays, Leaf, LogIn, Recycle, Trash2 } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const links = [
  {
    href: "/panduan",
    title: "Panduan Pilah",
    description: "Cara memilah sampah organik, anorganik, residu, dan B3.",
    icon: Leaf,
    color: "bg-cat-organik",
  },
  {
    href: "/jadwal",
    title: "Jadwal Layanan",
    description: "Hari dan jam pengambilan sampah di wilayahmu.",
    icon: CalendarDays,
    color: "bg-secondary",
  },
  {
    href: "/hasil",
    title: "Hasil TPS 3R",
    description: "Berapa kilogram yang diolah dan yang masih ke TPA.",
    icon: Recycle,
    color: "bg-accent",
  },
] as const;

export default function Home() {
  return (
    <main className="bg-brutal-grid flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-4 py-10 md:py-16">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-md border-3 border-ink bg-primary shadow-brutal-sm">
              <Trash2 aria-hidden className="size-6" />
            </span>
            <span className="font-heading text-xl font-bold">SiPilah 3R</span>
          </div>
          <Button asChild variant="neutral" size="sm">
            <Link href="/masuk">
              <LogIn aria-hidden />
              Masuk petugas
            </Link>
          </Button>
        </header>

        <section className="flex flex-col gap-6 rounded-md border-3 border-ink bg-card p-6 shadow-brutal-lg md:p-10">
          <Badge variant="secondary">Kota Semarang · Uji coba TPS 3R</Badge>
          <h1 className="text-4xl leading-none md:text-6xl">
            Catat setiap kilo.
            <br />
            Kurangi yang ke TPA.
          </h1>
          <p className="max-w-2xl text-lg text-muted-foreground">
            SiPilah 3R membantu petugas TPS 3R mencatat sampah masuk, diolah,
            disalurkan, dan residu ke TPA Jatibarang — tetap bisa dipakai saat
            sinyal hilang.
          </p>
          <div className="flex flex-wrap gap-4">
            <Button asChild size="lg">
              <Link href="/panduan">Mulai memilah</Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="/hasil">Lihat hasil</Link>
            </Button>
          </div>
        </section>

        <section className="grid gap-6 md:grid-cols-3">
          {links.map(({ href, title, description, icon: Icon, color }) => (
            <Link key={href} href={href} className="group rounded-md">
              <Card className="h-full transition-transform group-hover:translate-x-[2px] group-hover:translate-y-[2px] group-hover:shadow-brutal-sm motion-reduce:transition-none">
                <CardHeader>
                  <span
                    className={`mb-2 grid size-12 place-items-center rounded-md border-2 border-ink ${color}`}
                  >
                    <Icon aria-hidden className="size-6" />
                  </span>
                  <CardTitle>{title}</CardTitle>
                  <CardDescription>{description}</CardDescription>
                </CardHeader>
                <CardContent />
              </Card>
            </Link>
          ))}
        </section>
      </div>
    </main>
  );
}

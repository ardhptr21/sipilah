import { ArrowLeft, Ban, Check, Lightbulb } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PublicShell } from "@/components/public/public-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { GUIDE, guideBySlug } from "@/content/panduan";

export function generateStaticParams() {
  return GUIDE.map((g) => ({ kategori: g.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/panduan/[kategori]">): Promise<Metadata> {
  const g = guideBySlug((await params).kategori);
  return g
    ? { title: `Panduan: ${g.title}`, description: g.summary }
    : { title: "Panduan pilah" };
}

export default function GuidePage({
  params,
}: PageProps<"/panduan/[kategori]">) {
  // URL data is read inside Suspense, so the shell (header, back link) is
  // shared by every category and navigation paints at once.
  return (
    <PublicShell active="/panduan">
      <Link
        href="/panduan"
        className="inline-flex items-center gap-1 self-start font-bold underline decoration-2 underline-offset-4"
      >
        <ArrowLeft aria-hidden className="size-4" /> Semua kategori
      </Link>
      <Suspense fallback={<GuideSkeleton />}>
        <GuideDetail params={params} />
      </Suspense>
    </PublicShell>
  );
}

function GuideSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <Skeleton className="h-40 border-3 border-ink" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-56" />
        <Skeleton className="h-56" />
      </div>
    </div>
  );
}

async function GuideDetail({
  params,
}: Pick<PageProps<"/panduan/[kategori]">, "params">) {
  const g = guideBySlug((await params).kategori);
  if (!g) notFound();

  return (
    <>
      <div
        className={`rounded-md border-3 border-ink p-6 shadow-brutal-lg bg-${g.colorToken}`}
      >
        <h1 className="text-4xl md:text-5xl">{g.title}</h1>
        <p className="mt-2 max-w-2xl text-lg">{g.summary}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <List
          title="Masuk ke sini"
          items={g.masuk}
          icon={Check}
          tone="bg-primary"
        />
        <List
          title="Jangan dicampur"
          items={g.jangan}
          icon={Ban}
          tone="bg-destructive"
        />
      </div>
      <List title="Tips" items={g.tips} icon={Lightbulb} tone="bg-secondary" />
    </>
  );
}

function List({
  title,
  items,
  icon: Icon,
  tone,
}: {
  title: string;
  items: string[];
  icon: typeof Check;
  tone: string;
}) {
  return (
    <section className="rounded-md border-3 border-ink bg-card p-5 shadow-brutal">
      <h2 className="flex items-center gap-2 text-xl">
        <span
          className={`grid size-8 place-items-center rounded-md border-2 border-ink ${tone}`}
        >
          <Icon aria-hidden className="size-5" />
        </span>
        {title}
      </h2>
      <ul className="mt-3 flex flex-col gap-2 text-lg">
        {items.map((item) => (
          <li
            key={item}
            className="border-b-2 border-ink/10 pb-2 last:border-0"
          >
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

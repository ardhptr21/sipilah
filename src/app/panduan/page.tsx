import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { GuideSearch } from "@/components/public/guide-search";
import { PublicShell, PublicTitle } from "@/components/public/public-shell";
import { GUIDE } from "@/content/panduan";

export const metadata: Metadata = {
  title: "Panduan pilah",
  description:
    "Cara memilah sampah rumah tangga untuk TPS 3R: organik, anorganik, residu, dan B3.",
};

export default function PanduanPage() {
  return (
    <PublicShell active="/panduan">
      <PublicTitle
        title="Panduan pilah"
        description="Pisahkan sejak di rumah. Sampah yang terpilah bisa diolah; yang tercampur berakhir di TPA Jatibarang."
      />
      <GuideSearch guide={GUIDE} />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {GUIDE.map((g) => (
          <li key={g.slug}>
            <Link
              href={`/panduan/${g.slug}`}
              className={`flex h-full flex-col gap-2 rounded-md border-3 border-ink p-5 shadow-brutal transition-transform duration-100 hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-brutal-sm motion-reduce:transition-none bg-${g.colorToken}`}
            >
              <span className="font-heading text-2xl font-bold">{g.title}</span>
              <span className="flex-1">{g.summary}</span>
              <span className="inline-flex items-center gap-1 font-bold">
                Lihat contoh <ArrowRight aria-hidden className="size-4" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </PublicShell>
  );
}

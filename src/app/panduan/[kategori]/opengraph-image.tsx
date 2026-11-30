import { GUIDE, guideBySlug } from "@/content/panduan";
import { OG_SIZE, ogCard } from "@/lib/og/card";

export const alt = "Panduan pilah SiPilah 3R";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return GUIDE.map((g) => ({ kategori: g.slug }));
}

const COLORS: Record<string, string> = {
  "cat-organik": "#4ade80",
  "cat-plastik": "#60a5fa",
  "cat-kertas": "#fde047",
  "cat-logam": "#cbd5e1",
  "cat-kaca": "#5eead4",
  "cat-residu": "#f87171",
  "cat-b3": "#fb923c",
};

export default async function Image({
  params,
}: {
  params: Promise<{ kategori: string }>;
}) {
  const g = guideBySlug((await params).kategori);
  return ogCard({
    title: g ? `Pilah: ${g.title}` : "Panduan pilah",
    subtitle: g?.summary ?? "Cara memilah sampah rumah tangga",
    color: g ? (COLORS[g.colorToken] ?? "#22c55e") : "#22c55e",
  });
}

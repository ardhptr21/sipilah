import { OG_SIZE, ogCard } from "@/lib/og/card";

export const alt = "Hasil TPS 3R";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard({
    title: "Hasil TPS 3R",
    subtitle: "Diterima, diolah, dan residu ke TPA",
    color: "#60a5fa",
  });
}

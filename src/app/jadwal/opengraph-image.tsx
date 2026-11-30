import { OG_SIZE, ogCard } from "@/lib/og/card";

export const alt = "Jadwal layanan TPS 3R";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard({
    title: "Jadwal layanan",
    subtitle: "Hari dan jam pengambilan per wilayah",
    color: "#facc15",
  });
}

import { OG_SIZE, ogCard } from "@/lib/og/card";

export const alt = "SiPilah 3R";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard({
    title: "Setiap kilo tercatat. Lebih sedikit ke TPA.",
    subtitle: "Kota Semarang · pencatatan TPS 3R",
    color: "#22c55e",
  });
}

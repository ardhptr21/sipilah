import { OG_SIZE, ogCard } from "@/lib/og/card";

export const alt = "Panduan pilah SiPilah 3R";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard({
    title: "Panduan pilah",
    subtitle: "Organik, anorganik, residu, dan B3",
    color: "#4ade80",
  });
}

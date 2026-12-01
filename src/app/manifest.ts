import type { MetadataRoute } from "next";

// PWA manifest (PRD §11, §12). Icons in /public/icons come from docs/brand (team reference logo):
// bun run scripts/brand/build-logo.ts && node scripts/brand/render-icons.mjs
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SiPilah 3R",
    short_name: "SiPilah",
    description: "Pencatatan aliran sampah TPS 3R — tetap jalan tanpa sinyal.",
    lang: "id",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fffbeb",
    theme_color: "#22c55e",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

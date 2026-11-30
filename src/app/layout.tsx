import type { Metadata, Viewport } from "next";
import { DM_Sans, Space_Grotesk, Space_Mono } from "next/font/google";
import { ServiceWorker } from "@/components/pwa/service-worker";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// next/font self-hosts the files at build time, so they keep working offline (PRD §15.3).
const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "700"],
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const spaceMono = Space_Mono({
  variable: "--font-space-mono",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "SiPilah 3R",
    template: "%s · SiPilah 3R",
  },
  description:
    "Pencatatan dan pemantauan aliran sampah TPS 3R di Kota Semarang — bisa dipakai tanpa sinyal.",
  applicationName: "SiPilah 3R",
};

export const viewport: Viewport = {
  themeColor: "#22c55e",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${spaceGrotesk.variable} ${dmSans.variable} ${spaceMono.variable} h-full`}
    >
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster />
        <ServiceWorker />
      </body>
    </html>
  );
}

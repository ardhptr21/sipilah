import {
  AlertTriangle,
  ClipboardCheck,
  Cog,
  Droplets,
  Handshake,
  Inbox,
  PackageOpen,
  Scale,
  Truck,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import { TodayPanel } from "@/components/capture/today-panel";
import { TileGridSkeleton } from "@/components/skeletons";
import { RECORDER_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Catat" };

const tiles: {
  label: string;
  icon: typeof Scale;
  color: string;
  href?: string;
}[] = [
  {
    label: "Terima Sampah",
    icon: Scale,
    color: "bg-cat-organik",
    href: "/app/catat/terima",
  },
  { label: "Olah", icon: Cog, color: "bg-accent", href: "/app/catat/olah" },
  {
    label: "Salurkan",
    icon: PackageOpen,
    color: "bg-secondary",
    href: "/app/catat/salur",
  },
  {
    label: "Residu ke TPA",
    icon: Truck,
    color: "bg-cat-residu",
    href: "/app/catat/residu",
  },
  {
    label: "Stok Opname",
    icon: ClipboardCheck,
    color: "bg-cat-logam",
    href: "/app/catat/stok-opname",
  },
  {
    label: "Kendala",
    icon: AlertTriangle,
    color: "bg-status-dilaporkan",
    href: "/app/catat/kendala",
  },
];

const secondary = [
  { href: "/app/catat/susut", label: "Catat susut", icon: Droplets },
  { href: "/app/konfirmasi", label: "Konfirmasi penerima", icon: Handshake },
  { href: "/app/antrean", label: "Antrean sinkron", icon: Inbox },
];

export default function CatatPage() {
  return (
    <Suspense fallback={<TileGridSkeleton />}>
      <Catat />
    </Suspense>
  );
}

async function Catat() {
  const user = await requireRole(RECORDER_ROLES);
  const facilities = user.memberships
    .filter((m) => (RECORDER_ROLES as readonly string[]).includes(m.role))
    .map((m) => m.facilityName)
    .join(", ");
  return (
    <>
      <PageTitle
        title={`Halo, ${user.name}`}
        description={`Pencatatan untuk ${facilities}. Semua formulir bisa dipakai tanpa sinyal; terkirim otomatis saat ada sinyal.`}
      />
      <TodayPanel userId={user.id} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {tiles.map(({ label, icon: Icon, color, href }) =>
          href ? (
            <Link
              key={label}
              href={href}
              className={`flex min-h-32 flex-col justify-between rounded-md border-3 border-ink p-4 shadow-brutal-lg transition-transform duration-100 hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-brutal motion-reduce:transition-none ${color}`}
            >
              <Icon aria-hidden className="size-8" />
              <span className="font-heading text-lg font-bold">{label}</span>
            </Link>
          ) : (
            <div
              key={label}
              aria-disabled
              className={`flex min-h-32 flex-col justify-between rounded-md border-3 border-ink p-4 opacity-60 ${color}`}
            >
              <Icon aria-hidden className="size-8" />
              <span className="font-heading text-lg font-bold">{label}</span>
              <span className="text-xs font-bold uppercase">Segera</span>
            </div>
          ),
        )}
      </div>
      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
        {secondary.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="inline-flex items-center gap-2 font-heading font-bold underline decoration-2 underline-offset-4"
          >
            <Icon aria-hidden className="size-5" /> {label}
          </Link>
        ))}
      </div>
    </>
  );
}

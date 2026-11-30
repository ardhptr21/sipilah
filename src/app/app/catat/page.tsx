import {
  AlertTriangle,
  ClipboardCheck,
  Cog,
  PackageOpen,
  Scale,
  Truck,
} from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import { TileGridSkeleton } from "@/components/skeletons";
import { RECORDER_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Catat" };

const tiles = [
  { label: "Terima Sampah", icon: Scale, color: "bg-cat-organik" },
  { label: "Olah", icon: Cog, color: "bg-accent" },
  { label: "Salurkan", icon: PackageOpen, color: "bg-secondary" },
  { label: "Residu ke TPA", icon: Truck, color: "bg-cat-residu" },
  { label: "Stok Opname", icon: ClipboardCheck, color: "bg-cat-logam" },
  { label: "Kendala", icon: AlertTriangle, color: "bg-status-dilaporkan" },
] as const;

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
        description={`Pencatatan untuk ${facilities}. Formulir menyusul di fase berikutnya.`}
      />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {tiles.map(({ label, icon: Icon, color }) => (
          <div
            key={label}
            aria-disabled
            className={`flex min-h-32 flex-col justify-between rounded-md border-3 border-ink p-4 opacity-80 shadow-brutal ${color}`}
          >
            <Icon aria-hidden className="size-8" />
            <span className="font-heading text-lg font-bold">{label}</span>
            <span className="text-xs font-bold uppercase">Segera</span>
          </div>
        ))}
      </div>
    </>
  );
}

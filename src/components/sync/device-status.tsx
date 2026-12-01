"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { HardDrive, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import { getMeta, localDb } from "@/offline/db";

// Device and storage status (PRD §14 /app/pengaturan, NFK05). Shows how much the
// browser lets SiPilah store, whether that storage is protected from automatic
// clean-up, and what is still waiting on this device.

const LOW_SPACE_BYTES = 50 * 1024 * 1024;

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 ** 3)
    return `${(bytes / 1024 ** 2).toFixed(1).replace(".", ",")} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1).replace(".", ",")} GB`;
}

type Estimate = { usage: number; quota: number } | null;

function useStorage() {
  const [estimate, setEstimate] = useState<Estimate | undefined>(undefined);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [offlineReady, setOfflineReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const s = navigator.storage;
    Promise.all([
      s?.estimate ? s.estimate() : Promise.resolve(null),
      s?.persisted ? s.persisted() : Promise.resolve(null),
    ]).then(([e, p]) => {
      if (!alive) return;
      setEstimate(e ? { usage: e.usage ?? 0, quota: e.quota ?? 0 } : null);
      setPersisted(p);
    });
    setOfflineReady(Boolean(navigator.serviceWorker?.controller));
    return () => {
      alive = false;
    };
  }, []);

  async function requestPersist() {
    const granted = (await navigator.storage?.persist?.()) ?? false;
    setPersisted(granted);
    if (granted) toast.success("Penyimpanan dilindungi.");
    else
      toast.error(
        "Browser menolak. Pasang aplikasi ke layar utama, lalu coba lagi.",
      );
  }

  return { estimate, persisted, offlineReady, requestPersist };
}

export function DeviceStatusCard({ userId }: { userId: string }) {
  const { estimate, persisted, offlineReady, requestPersist } = useStorage();
  const local = useLiveQuery(async () => {
    const [ops, photos, deviceId, ref] = await Promise.all([
      localDb.outbox.where("userId").equals(userId).toArray(),
      localDb.attachments.where("userId").equals(userId).toArray(),
      // Read-only: a live query may not write (getDeviceId() creates one).
      getMeta<string>("deviceId"),
      localDb.ref.get(userId),
    ]);
    const waitingPhotos = photos.filter((p) => p.status !== "terunggah");
    return {
      unsent: ops.filter(
        (o) => o.status === "pending" || o.status === "syncing",
      ).length,
      review: ops.filter((o) => o.status === "needs_review").length,
      photos: waitingPhotos.length,
      photoBytes: waitingPhotos.reduce((s, p) => s + (p.blob ? p.size : 0), 0),
      deviceId,
      pulledAt: ref?.pulledAt ?? null,
    };
  }, [userId]);

  const low =
    estimate && estimate.quota > 0
      ? estimate.quota - estimate.usage < LOW_SPACE_BYTES
      : false;
  const percent =
    estimate && estimate.quota > 0
      ? Math.min(100, (estimate.usage / estimate.quota) * 100)
      : 0;

  return (
    <section
      data-testid="device-status"
      className="rounded-md border-3 border-ink bg-card p-6 shadow-brutal lg:col-span-2"
    >
      <h2 className="flex items-center gap-2 text-xl">
        <HardDrive aria-hidden className="size-5" /> Perangkat ini
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Catatan dan foto disimpan di perangkat sampai terkirim. Jangan hapus
        data browser selagi masih ada yang menunggu.
      </p>

      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div>
          <p className="text-sm font-bold">Ruang penyimpanan browser</p>
          {estimate === undefined ? (
            <Skeleton className="mt-2 h-6 w-full" />
          ) : estimate === null ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Browser ini tidak melaporkan ruang penyimpanan.
            </p>
          ) : (
            <>
              {/* biome-ignore lint/a11y/useSemanticElements: native <meter> can't take the brutalist bar styling */}
              <div
                role="meter"
                aria-label="Ruang penyimpanan terpakai"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(percent)}
                className="mt-2 h-4 w-full overflow-hidden rounded-sm border-2 border-ink bg-white"
              >
                <div
                  className={
                    low ? "h-full bg-destructive" : "h-full bg-primary"
                  }
                  style={{ width: `${Math.max(percent, 1)}%` }}
                />
              </div>
              <p className="mt-1 font-mono text-xs" data-testid="storage-usage">
                {formatBytes(estimate.usage)} dari {formatBytes(estimate.quota)}{" "}
                terpakai
              </p>
              {low && (
                <p className="mt-2 border-2 border-ink bg-destructive px-2 py-1 text-sm font-bold">
                  Ruang hampir penuh. Sinkronkan sekarang dan kosongkan ruang di
                  HP.
                </p>
              )}
            </>
          )}

          <p className="mt-4 text-sm font-bold">Perlindungan data</p>
          {persisted === null ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Tidak didukung browser ini.
            </p>
          ) : persisted ? (
            <p className="mt-1 inline-flex items-center gap-1 text-sm">
              <ShieldCheck aria-hidden className="size-4" /> Dilindungi: browser
              tidak menghapusnya otomatis.
            </p>
          ) : (
            <div className="mt-1 flex flex-col items-start gap-2">
              <p className="text-sm">
                Belum dilindungi: saat HP kehabisan ruang, browser boleh
                menghapus data yang belum terkirim.
              </p>
              <Button size="sm" variant="secondary" onClick={requestPersist}>
                <ShieldCheck aria-hidden /> Lindungi penyimpanan
              </Button>
            </div>
          )}
        </div>

        <dl className="grid h-fit grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="font-bold">Belum terkirim</dt>
          <dd data-testid="device-unsent">
            {local ? `${local.unsent} catatan` : "…"}
          </dd>
          <dt className="font-bold">Perlu diperiksa</dt>
          <dd>{local ? `${local.review} catatan` : "…"}</dd>
          <dt className="font-bold">Foto menunggu</dt>
          <dd>
            {local
              ? `${local.photos} foto${local.photoBytes ? ` (${formatBytes(local.photoBytes)})` : ""}`
              : "…"}
          </dd>
          <dt className="font-bold">Data master</dt>
          <dd>
            {local?.pulledAt
              ? `diperbarui ${formatDateTime(local.pulledAt)}`
              : "belum diunduh"}
          </dd>
          <dt className="font-bold">Mode offline</dt>
          <dd>
            {offlineReady ? "siap" : "belum siap (buka sekali saat online)"}
          </dd>
          <dt className="font-bold">ID perangkat</dt>
          <dd className="font-mono text-xs break-all">
            {local ? (local.deviceId ?? "dibuat saat sinkron pertama") : "…"}
          </dd>
          <dt className="font-bold">Versi aplikasi</dt>
          <dd className="font-mono text-xs">
            {process.env.NEXT_PUBLIC_APP_VERSION ?? "dev"}
          </dd>
        </dl>
      </div>
    </section>
  );
}

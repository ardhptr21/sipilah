"use client";

import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  Check,
  HardDrive,
  RefreshCw,
  RotateCw,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime, formatTime } from "@/lib/format";
import { ENTITY_LABEL } from "@/lib/sync-protocol";
import { localDb, type OutboxItem } from "@/offline/db";
import {
  discardOp,
  discardPhoto,
  lastErrorKey,
  releaseHolds,
  retryOp,
  retryPhoto,
  syncNow,
} from "@/offline/sync-engine";
import { useOnline, useSyncSummary } from "./sync-status";

const SERVER_STATUS: Record<string, string> = {
  menunggu_validasi: "Menunggu validasi",
  tervalidasi: "Tervalidasi",
  ditolak: "Ditolak PJ",
  dibatalkan: "Dibatalkan",
};

/** FK10 Antrean: pending, failed and recently synced records on this device. */
export function QueueList({ userId }: { userId: string }) {
  const online = useOnline();
  const summary = useSyncSummary(userId);
  const [syncing, setSyncing] = useState(false);
  const data = useLiveQuery(async () => {
    const [items, records, lastError] = await Promise.all([
      localDb.outbox
        .where("userId")
        .equals(userId)
        .reverse()
        .sortBy("createdAt"),
      localDb.records.where("userId").equals(userId).toArray(),
      localDb.meta.get(lastErrorKey(userId)),
    ]);
    return {
      items: items.slice(0, 100),
      status: new Map(records.map((r) => [r.id, r])),
      lastError: (lastError?.value ?? null) as string | null,
    };
  }, [userId]);

  if (!data || !summary) {
    return (
      <div className="flex flex-col gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
    );
  }

  async function syncManually() {
    setSyncing(true);
    await releaseHolds(userId);
    await syncNow(userId);
    setSyncing(false);
  }

  const unsent = data.items.filter((i) => i.status !== "synced");
  const sent = data.items.filter((i) => i.status === "synced");

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-md border-3 border-ink bg-card p-5 shadow-brutal">
        <div>
          <p className="font-heading text-lg font-bold">
            {summary.pending > 0
              ? `${summary.pending} catatan menunggu dikirim`
              : "Semua catatan sudah terkirim"}
          </p>
          <p className="text-sm text-muted-foreground">
            {online ? "Online" : "Offline"}
            {summary.lastSync &&
              ` · sinkron terakhir ${formatTime(summary.lastSync)} WIB`}
          </p>
          {data.lastError && online && (
            <p className="mt-1 text-sm font-medium text-destructive-text">
              {data.lastError}
            </p>
          )}
          {summary.state === "needs_login" && (
            <p className="mt-1 text-sm font-medium text-destructive-text">
              Sesi berakhir. Masuk lagi; catatan tetap aman di perangkat.
            </p>
          )}
        </div>
        <Button onClick={syncManually} disabled={!online || syncing}>
          <RefreshCw
            aria-hidden
            className={syncing ? "motion-safe:animate-spin" : undefined}
          />
          {syncing ? "Menyinkronkan…" : "Sinkronkan"}
        </Button>
      </section>

      <section>
        <h2 className="mb-3 text-xl">Belum terkirim ({unsent.length})</h2>
        {unsent.length === 0 ? (
          <p className="text-muted-foreground">Tidak ada.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {unsent.map((item) => (
              <QueueItem key={item.opId} item={item} userId={userId} />
            ))}
          </ul>
        )}
      </section>

      <PhotoQueue userId={userId} />

      <section>
        <h2 className="mb-3 text-xl">Terkirim ({sent.length})</h2>
        {sent.length === 0 ? (
          <p className="text-muted-foreground">Belum ada.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {sent.map((item) => (
              <QueueItem
                key={item.opId}
                item={item}
                userId={userId}
                serverStatus={
                  data.status.get(item.entityId)?.validationStatus ??
                  item.result?.record?.validationStatus
                }
                dupFlag={
                  data.status.get(item.entityId)?.dupFlag ??
                  item.result?.record?.dupFlag
                }
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function QueueItem({
  item,
  userId,
  serverStatus,
  dupFlag,
}: {
  item: OutboxItem;
  userId: string;
  serverStatus?: string;
  dupFlag?: boolean;
}) {
  const review = item.status === "needs_review";
  const synced = item.status === "synced";
  const tone = synced
    ? "bg-white"
    : review
      ? "bg-destructive/15"
      : "bg-secondary/40";
  const badge = synced
    ? { text: "Tersinkron", icon: Check, cls: "bg-primary" }
    : review
      ? { text: "Perlu diperiksa", icon: AlertTriangle, cls: "bg-destructive" }
      : {
          text: "Tersimpan di perangkat",
          icon: HardDrive,
          cls: "bg-secondary",
        };
  const Icon = badge.icon;

  return (
    <li
      data-testid="queue-item"
      data-status={item.status}
      className={`rounded-md border-2 border-ink p-4 ${tone}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-heading font-bold">
            {ENTITY_LABEL[item.entity] ?? item.entity} · {item.summary}
          </p>
          <p className="font-mono text-xs text-muted-foreground">
            {formatDateTime(item.createdAt)}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 border-2 border-ink px-2 py-0.5 text-xs font-bold uppercase ${badge.cls}`}
        >
          <Icon aria-hidden className="size-3.5" /> {badge.text}
        </span>
      </div>
      {synced && serverStatus && (
        <p className="mt-2 text-sm">
          Server: {SERVER_STATUS[serverStatus] ?? serverStatus}
          {dupFlag && " · ditandai kemungkinan ganda"}
        </p>
      )}
      {review && (
        <>
          <ul className="mt-2 list-inside list-disc text-sm text-destructive-text">
            {(item.errors ?? []).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="neutral"
              onClick={() => void retryOp(userId, item.opId)}
            >
              <RotateCw aria-hidden /> Kirim ulang
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={async () => {
                await discardOp(item.opId);
                toast("Catatan dibuang dari antrean.");
              }}
            >
              <Trash2 aria-hidden /> Buang
            </Button>
          </div>
        </>
      )}
    </li>
  );
}

const PHOTO_ENTITY_LABEL: Record<string, string> = {
  distribution: "Bukti serah terima",
  residue_shipment: "Bukti residu",
  issue: "Foto kendala",
};

/** Proof photos not yet on the server (PRD §11.4); hidden when there are none. */
function PhotoQueue({ userId }: { userId: string }) {
  const photos = useLiveQuery(
    () =>
      localDb.attachments
        .where("[userId+status]")
        .anyOf([
          [userId, "menunggu_unggah"],
          [userId, "gagal"],
        ])
        .sortBy("createdAt"),
    [userId],
  );
  if (!photos || photos.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-xl">Foto belum terunggah ({photos.length})</h2>
      <ul className="flex flex-col gap-3">
        {photos.map((p) => (
          <li
            key={p.id}
            data-testid="queue-photo"
            data-status={p.status}
            className={`rounded-md border-2 border-ink p-4 ${p.status === "gagal" ? "bg-destructive/15" : "bg-secondary/40"}`}
          >
            <p className="font-heading font-bold">
              {PHOTO_ENTITY_LABEL[p.entity] ?? "Foto"} ·{" "}
              {Math.round(p.size / 1000)} KB
            </p>
            <p className="font-mono text-xs text-muted-foreground">
              {formatDateTime(p.createdAt)} ·{" "}
              {p.status === "gagal"
                ? "gagal"
                : "menunggu catatannya tersinkron atau sinyal"}
            </p>
            {p.error && (
              <p className="mt-1 text-sm text-destructive-text">{p.error}</p>
            )}
            {p.status === "gagal" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="neutral"
                  onClick={() => void retryPhoto(userId, p.id)}
                >
                  <RotateCw aria-hidden /> Kirim ulang
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={async () => {
                    await discardPhoto(p.id);
                    toast("Foto dibuang dari antrean.");
                  }}
                >
                  <Trash2 aria-hidden /> Buang
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

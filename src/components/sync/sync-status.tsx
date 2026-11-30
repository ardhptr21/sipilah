"use client";

import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  Check,
  CloudOff,
  HardDrive,
  LogIn,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { formatTime } from "@/lib/format";
import { localDb } from "@/offline/db";
import {
  lastSyncKey,
  type SyncState,
  startSyncEngine,
  syncStateKey,
} from "@/offline/sync-engine";

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/** Live counts + state for the signed-in user's outbox and photo queue. */
export function useSyncSummary(userId: string) {
  return useLiveQuery(async () => {
    const [pending, review, photos, failedPhotos, state, lastSync] =
      await Promise.all([
        localDb.outbox
          .where("[userId+status]")
          .anyOf([
            [userId, "pending"],
            [userId, "syncing"],
          ])
          .count(),
        localDb.outbox
          .where("[userId+status]")
          .equals([userId, "needs_review"])
          .count(),
        localDb.attachments
          .where("[userId+status]")
          .equals([userId, "menunggu_unggah"])
          .count(),
        localDb.attachments
          .where("[userId+status]")
          .equals([userId, "gagal"])
          .count(),
        localDb.meta.get(syncStateKey(userId)),
        localDb.meta.get(lastSyncKey(userId)),
      ]);
    // Photos waiting to upload count as unsent too (they block a safe logout).
    return {
      pending: pending + photos,
      review: review + failedPhotos,
      state: (state?.value ?? "idle") as SyncState,
      lastSync: (lastSync?.value ?? null) as string | null,
    };
  }, [userId]);
}

/** Starts the sync engine for this user. Mount exactly once in the app shell. */
export function SyncEngine({ userId }: { userId: string }) {
  useEffect(() => startSyncEngine(userId), [userId]);
  return null;
}

/**
 * Always-visible sync status (PRD §15.7 SyncStatusPill). Display only; the
 * engine is started by <SyncEngine>. `block` fills the width (sidebar).
 */
export function SyncStatusPill({
  userId,
  block = false,
}: {
  userId: string;
  block?: boolean;
}) {
  const online = useOnline();
  const summary = useSyncSummary(userId);

  if (!summary) {
    return (
      <span
        className={`h-9 animate-pulse rounded-md bg-ink/10 ${block ? "w-full" : "w-28"}`}
      />
    );
  }

  const { pending, review, state, lastSync } = summary;
  let tone = "bg-primary";
  let icon = <Check aria-hidden className="size-4" />;
  let label = lastSync ? `Tersinkron ${formatTime(lastSync)}` : "Tersinkron";

  if (state === "needs_login") {
    tone = "bg-destructive";
    icon = <LogIn aria-hidden className="size-4" />;
    label = "Masuk lagi untuk sinkron";
  } else if (review > 0) {
    tone = "bg-destructive";
    icon = <AlertTriangle aria-hidden className="size-4" />;
    label = `${review} perlu diperiksa`;
  } else if (!online && pending > 0) {
    tone = "bg-secondary";
    icon = <CloudOff aria-hidden className="size-4" />;
    label = `Offline · ${pending} di perangkat`;
  } else if (!online) {
    tone = "bg-secondary";
    icon = <CloudOff aria-hidden className="size-4" />;
    label = "Offline";
  } else if (state === "syncing" && pending > 0) {
    tone = "bg-accent";
    icon = (
      <RefreshCw aria-hidden className="size-4 motion-safe:animate-spin" />
    );
    label = `Mengirim ${pending}…`;
  } else if (pending > 0) {
    tone = "bg-secondary";
    icon = <HardDrive aria-hidden className="size-4" />;
    label = `${pending} di perangkat`;
  }

  return (
    <Link
      href="/app/antrean"
      data-testid="sync-pill"
      data-pending={pending}
      data-review={review}
      className={`inline-flex h-9 items-center gap-2 rounded-md border-2 border-ink px-3 font-heading text-xs font-bold shadow-brutal-sm ${block ? "w-full" : ""} ${tone}`}
      aria-label={`Status sinkron: ${label}. Buka antrean.`}
    >
      {icon}
      <span className={block ? "truncate" : "max-w-36 truncate"}>{label}</span>
    </Link>
  );
}

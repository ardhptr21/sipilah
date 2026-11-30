"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { WifiOff } from "lucide-react";
import { useEffect } from "react";
import { useOnline } from "@/components/sync/sync-status";
import type { MasterData } from "@/lib/sync-protocol";
import { localDb } from "@/offline/db";
import { syncNow } from "@/offline/sync-engine";

export type MasterState =
  | { status: "loading" }
  /** Offline and nothing cached yet: the form can't be shown. */
  | { status: "missing" }
  | { status: "ready"; master: MasterData };

/**
 * Master data for capture forms, read from the device cache (works offline).
 * A first visit, or a cache from an older app version that lacks newer lists,
 * fetches it and keeps retrying every 5 s while online so the form never sticks.
 */
export function useMasterData(userId: string): MasterState {
  const ref = useLiveQuery(() => localDb.ref.get(userId), [userId]);
  const online = useOnline();
  const loaded = ref !== undefined;
  // Caches written by an older app version (no open batches yet) are stale.
  const master = ref?.master?.openBatches ? ref.master : undefined;
  const stale = loaded && !master;

  useEffect(() => {
    if (!stale || !online) return;
    void syncNow(userId);
    const retry = window.setInterval(() => void syncNow(userId), 5000);
    return () => window.clearInterval(retry);
  }, [stale, online, userId]);

  if (master) return { status: "ready", master };
  // An older cache is still usable offline for forms that don't need new lists.
  if (!online && ref?.master)
    return { status: "ready", master: upgrade(ref.master) };
  if (!loaded || online) return { status: "loading" };
  return { status: "missing" };
}

function upgrade(master: MasterData): MasterData {
  return {
    ...master,
    productTypes: master.productTypes ?? [],
    processTypes: master.processTypes ?? [],
    partners: master.partners ?? [],
    openBatches: master.openBatches ?? [],
  };
}

export function MasterMissing({ what }: { what: string }) {
  return (
    <div className="flex items-start gap-3 rounded-md border-3 border-ink bg-secondary p-5 shadow-brutal">
      <WifiOff aria-hidden className="mt-0.5 size-6 shrink-0" />
      <p>
        Data {what} belum tersimpan di perangkat ini. Buka halaman ini sekali
        saat ada sinyal, setelah itu bisa dipakai offline.
      </p>
    </div>
  );
}

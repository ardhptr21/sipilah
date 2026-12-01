"use client";

import { cn } from "cn";
import { useLiveQuery } from "dexie-react-hooks";
import { Cog, Inbox, ListChecks, Scale } from "lucide-react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import type { IntakePayload } from "@/lib/intake";
import { wibDateKey } from "@/lib/period";
import { formatKg } from "@/lib/weight";
import { localDb } from "@/offline/db";
import { useOpenBatches } from "./batch-workspace";
import { useMasterData } from "./use-master-data";

/**
 * "Hari ini" on Beranda catat: what this user recorded today and what still
 * needs attention. Reads only the device (works offline); every figure links
 * to where it is handled.
 */
export function TodayPanel({ userId }: { userId: string }) {
  const state = useMasterData(userId);
  const master = state.status === "ready" ? state.master : undefined;
  const batches = useOpenBatches(userId, master);
  const today = useLiveQuery(async () => {
    const key = wibDateKey(new Date());
    const items = await localDb.outbox.where("userId").equals(userId).toArray();
    const mine = items.filter(
      (i) =>
        wibDateKey(
          new Date(
            (i.payload as { occurredAt?: string }).occurredAt ?? i.createdAt,
          ),
        ) === key,
    );
    const intakeDag = mine
      .filter((i) => i.entity === "intake")
      .reduce((s, i) => {
        const p = i.payload as IntakePayload;
        return s + (p.grossDag - p.tareDag);
      }, 0);
    return {
      records: mine.length,
      intakeDag,
      loads: mine.filter((i) => i.entity === "intake").length,
      unsent: items.filter(
        (i) => i.status === "pending" || i.status === "syncing",
      ).length,
      review: items.filter((i) => i.status === "needs_review").length,
    };
  }, [userId]);

  if (!today) return <Skeleton className="h-36 border-3 border-ink" />;

  const stats = [
    {
      href: "/app/catat/terima",
      icon: Scale,
      label: "Diterima hari ini",
      value: `${formatKg(today.intakeDag)} kg`,
      note: `${today.loads} muatan`,
      tone: "bg-cat-organik",
    },
    {
      href: "/app/catatan",
      icon: ListChecks,
      label: "Catatan hari ini",
      value: String(today.records),
      note: "semua jenis",
      tone: "bg-card",
    },
    {
      href: "/app/antrean",
      icon: Inbox,
      label: "Belum terkirim",
      value: String(today.unsent + today.review),
      note:
        today.review > 0
          ? `${today.review} perlu diperiksa`
          : today.unsent > 0
            ? "terkirim saat ada sinyal"
            : "semua terkirim",
      tone:
        today.review > 0
          ? "bg-destructive"
          : today.unsent > 0
            ? "bg-secondary"
            : "bg-card",
    },
    {
      href: "/app/catat/olah",
      icon: Cog,
      label: "Batch berjalan",
      value: batches ? String(batches.length) : "…",
      note: batches?.length ? "selesaikan saat jadi" : "tidak ada",
      tone: "bg-accent",
    },
  ];

  return (
    <section
      aria-label="Ringkasan hari ini"
      data-testid="today-panel"
      className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      {stats.map((s) => (
        <Link
          key={s.label}
          href={s.href}
          className={cn(
            "flex flex-col gap-1 rounded-md border-2 border-ink p-3 shadow-brutal-sm transition-transform hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none motion-reduce:transition-none",
            s.tone,
          )}
        >
          <span className="flex items-center gap-2 text-sm font-bold">
            <s.icon aria-hidden className="size-4" /> {s.label}
          </span>
          <span className="font-heading text-2xl leading-tight font-bold">
            {s.value}
          </span>
          <span className="text-xs">{s.note}</span>
        </Link>
      ))}
    </section>
  );
}

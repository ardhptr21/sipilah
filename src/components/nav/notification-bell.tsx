"use client";

import { cn } from "cn";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Notice } from "@/server/notifications";

const REFRESH_MS = 60_000;

const TONE: Record<Notice["tone"], string> = {
  warn: "bg-secondary",
  danger: "bg-destructive",
  info: "bg-accent",
};

/**
 * Bell in the app header: things waiting for this user (validations,
 * corrections, issues, rejected records). Online only; refreshes on open,
 * on focus and every minute. Nothing is pushed, so no HTTPS/permission needed.
 */
export function NotificationBell({ className }: { className?: string }) {
  const [items, setItems] = useState<Notice[] | null>(null);

  const load = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      const res = await fetch("/api/notifikasi", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items: Notice[] };
      setItems(data.items);
    } catch {
      // Offline or server busy: keep the last known list.
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
    };
  }, [load]);

  const total = items?.reduce((s, i) => s + i.count, 0) ?? 0;
  // The accessible name repeats the badge exactly (axe: label-content-name).
  const badge = total > 99 ? "99+" : String(total);

  return (
    <DropdownMenu onOpenChange={(open) => open && void load()}>
      <DropdownMenuTrigger
        aria-label={total > 0 ? `Notifikasi, ${badge} menunggu` : "Notifikasi"}
        data-testid="notification-bell"
        className={cn(
          "relative grid size-10 shrink-0 place-items-center rounded-md border-2 border-ink bg-card shadow-brutal-sm hover:bg-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring",
          className,
        )}
      >
        <Bell aria-hidden className="size-5" />
        {total > 0 && (
          <span className="absolute -top-2 -right-2 min-w-5 rounded-full border-2 border-ink bg-destructive px-1 text-center font-mono text-[11px] leading-4 font-bold">
            {badge}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-80 max-w-[calc(100vw-2rem)] rounded-md border-3 border-ink bg-card p-2 shadow-brutal ring-0"
      >
        <DropdownMenuLabel className="font-heading text-base font-bold">
          Notifikasi
        </DropdownMenuLabel>
        {items === null ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">Memuat…</p>
        ) : items.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">
            Tidak ada yang menunggu. Semua beres.
          </p>
        ) : (
          items.map((n) => (
            <DropdownMenuItem key={n.key} asChild className="p-0">
              <Link
                href={n.href}
                className="flex items-center gap-3 rounded-md px-2 py-2 focus:bg-muted"
              >
                <span
                  className={cn(
                    "grid min-w-8 place-items-center rounded-sm border-2 border-ink px-1 font-mono text-sm font-bold",
                    TONE[n.tone],
                  )}
                >
                  {n.count}
                </span>
                <span className="text-sm font-medium">{n.label}</span>
              </Link>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

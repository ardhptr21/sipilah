"use client";

import { ArrowRight, Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { decideCorrectionAction } from "@/app/app/validasi/actions";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { FIELD_LABEL, formatValue } from "@/lib/record-values";
import { RECORD_LABEL, type RecordType } from "@/lib/records";
import { ReasonDialog } from "./reason-dialog";

export type CorrectionItem = {
  id: string;
  type: RecordType;
  summary: string;
  requestedByName: string;
  createdAt: string;
  reason: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  stale: boolean;
};

/** Pending correction requests with a before → after diff (PRD FK09). */
export function CorrectionReview({
  items,
  names,
}: {
  items: CorrectionItem[];
  names: Record<string, string>;
}) {
  const router = useRouter();
  const [rejecting, setRejecting] = useState<CorrectionItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  async function decide(item: CorrectionItem, approve: boolean, note?: string) {
    setBusy(item.id);
    const result = await decideCorrectionAction({
      requestId: item.id,
      approve,
      note,
    });
    setBusy(null);
    if (result?.ok) toast.success(result.message);
    else toast.error(result?.message ?? "Gagal.");
    startTransition(() => router.refresh());
    return Boolean(result?.ok);
  }

  return (
    <>
      <ul className="flex flex-col gap-3">
        {items.map((item) => {
          const changed = Object.keys(item.after).filter(
            (k) => (item.before[k] ?? null) !== (item.after[k] ?? null),
          );
          return (
            <li
              key={item.id}
              data-testid="correction-item"
              className="rounded-md border-3 border-ink bg-card p-4 shadow-brutal-sm"
            >
              <p className="font-mono text-xs font-bold text-muted-foreground uppercase">
                Koreksi {RECORD_LABEL[item.type]}
              </p>
              <p className="font-heading font-bold">{item.summary}</p>
              <p className="font-mono text-xs text-muted-foreground">
                {formatDateTime(item.createdAt)} · diajukan{" "}
                {item.requestedByName}
              </p>
              <p className="mt-2 text-sm">Alasan: {item.reason}</p>
              <dl className="mt-3 grid gap-1 rounded-md border-2 border-ink bg-white p-3 text-sm">
                {changed.map((k) => (
                  <div key={k} className="flex flex-wrap items-center gap-2">
                    <dt className="w-28 shrink-0 font-bold">
                      {FIELD_LABEL[k] ?? k}
                    </dt>
                    <dd className="flex flex-wrap items-center gap-2 font-mono">
                      <span className="line-through decoration-2">
                        {formatValue(k, item.before[k], names)}
                      </span>
                      <ArrowRight aria-hidden className="size-4" />
                      <span className="bg-secondary px-1 font-bold">
                        {formatValue(k, item.after[k], names)}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
              {item.stale && (
                <p className="mt-2 text-sm font-medium text-destructive-text">
                  Catatan sudah berubah sejak koreksi diajukan; menyetujui akan
                  ditolak sebagai konflik versi.
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={busy === item.id}
                  onClick={() => void decide(item, true)}
                >
                  <Check aria-hidden /> Setujui
                </Button>
                <Button
                  size="sm"
                  variant="neutral"
                  disabled={busy === item.id}
                  onClick={() => setRejecting(item)}
                >
                  <X aria-hidden /> Tolak
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      <ReasonDialog
        open={rejecting !== null}
        onOpenChange={(open) => !open && setRejecting(null)}
        title="Tolak koreksi"
        description="Catatan tetap seperti semula. Alasan terlihat oleh petugas."
        confirmLabel="Tolak koreksi"
        onConfirm={async (note) =>
          rejecting ? decide(rejecting, false, note) : false
        }
      />
    </>
  );
}

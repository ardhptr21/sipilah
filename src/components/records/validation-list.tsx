"use client";

import { Ban, CheckCheck, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { changeValidationAction } from "@/app/app/validasi/actions";
import { Button } from "@/components/ui/button";
import {
  RECORD_LABEL,
  TRANSITIONS,
  type ValidationAction,
} from "@/lib/records";
import { ReasonDialog } from "./reason-dialog";
import { type RecordItemData, RecordText, StatusBadge } from "./record-item";

type Pending = { action: "tolak" | "batalkan"; items: RecordItemData[] };

/**
 * Validation list (PRD FK09): tick records and validate them in one go, or
 * reject / cancel one with a reason. Possible duplicates are listed first.
 */
export function ValidationList({ items }: { items: RecordItemData[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<Pending | null>(null);
  const [isPending, startTransition] = useTransition();

  const sorted = useMemo(
    () =>
      [...items].sort(
        (a, b) =>
          Number(b.dupFlag || b.clockSkew) - Number(a.dupFlag || a.clockSkew) ||
          b.occurredAt.localeCompare(a.occurredAt),
      ),
    [items],
  );
  const validatable = sorted.filter((i) =>
    (TRANSITIONS.validasi.from as readonly string[]).includes(
      i.validationStatus,
    ),
  );
  const chosen = validatable.filter((i) => selected.has(i.id));
  const allChosen =
    validatable.length > 0 && chosen.length === validatable.length;

  async function run(
    action: ValidationAction,
    list: RecordItemData[],
    reason?: string,
  ): Promise<boolean> {
    // One call per record type (each type is its own table).
    const byType = new Map<string, string[]>();
    for (const item of list) {
      byType.set(item.type, [...(byType.get(item.type) ?? []), item.id]);
    }
    let ok = true;
    for (const [type, ids] of byType) {
      const result = await changeValidationAction({
        type,
        action,
        ids,
        reason,
      });
      if (!result?.ok) {
        ok = false;
        toast.error(result?.message ?? "Gagal.");
      } else {
        toast.success(
          `${RECORD_LABEL[type as RecordItemData["type"]]}: ${result.message}`,
        );
      }
    }
    setSelected(new Set());
    startTransition(() => router.refresh());
    return ok;
  }

  if (items.length === 0) {
    return (
      <p className="rounded-md border-2 border-dashed border-ink/40 p-6 text-center text-muted-foreground">
        Tidak ada catatan untuk filter ini.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {validatable.length > 0 && (
        <div className="sticky top-14 z-10 flex flex-wrap items-center justify-between gap-3 rounded-md border-3 border-ink bg-card p-3 shadow-brutal-sm lg:top-2">
          <label className="flex cursor-pointer items-center gap-2 font-bold">
            <input
              type="checkbox"
              className="size-5 accent-ink"
              checked={allChosen}
              onChange={(e) =>
                setSelected(
                  e.target.checked
                    ? new Set(validatable.map((i) => i.id))
                    : new Set(),
                )
              }
            />
            Pilih semua ({validatable.length})
          </label>
          <Button
            disabled={chosen.length === 0 || isPending}
            onClick={() => void run("validasi", chosen)}
          >
            <CheckCheck aria-hidden />
            Validasi{" "}
            {chosen.length > 0 ? `${chosen.length} terpilih` : "terpilih"}
          </Button>
        </div>
      )}

      <ul className="flex flex-col gap-2">
        {sorted.map((item) => {
          const canValidate = validatable.includes(item);
          const canReject = (
            TRANSITIONS.tolak.from as readonly string[]
          ).includes(item.validationStatus);
          const canCancel = (
            TRANSITIONS.batalkan.from as readonly string[]
          ).includes(item.validationStatus);
          return (
            <li
              key={`${item.type}:${item.id}`}
              data-testid="validation-item"
              className="flex flex-wrap items-start gap-3 rounded-md border-2 border-ink bg-white p-3"
            >
              {canValidate ? (
                <input
                  type="checkbox"
                  aria-label={`Pilih ${item.summary}`}
                  className="mt-1 size-5 shrink-0 accent-ink"
                  checked={selected.has(item.id)}
                  onChange={(e) => {
                    const next = new Set(selected);
                    if (e.target.checked) next.add(item.id);
                    else next.delete(item.id);
                    setSelected(next);
                  }}
                />
              ) : (
                <span className="size-5 shrink-0" />
              )}
              <RecordText item={item} />
              <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:flex-col sm:items-end">
                <StatusBadge status={item.validationStatus} />
                <div className="flex gap-2">
                  {canReject && (
                    <Button
                      size="sm"
                      variant="neutral"
                      onClick={() =>
                        setDialog({ action: "tolak", items: [item] })
                      }
                    >
                      <X aria-hidden /> Tolak
                    </Button>
                  )}
                  {canCancel && (
                    <Button
                      size="sm"
                      variant="neutral"
                      onClick={() =>
                        setDialog({ action: "batalkan", items: [item] })
                      }
                    >
                      <Ban aria-hidden /> Batalkan
                    </Button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <ReasonDialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
        title={
          dialog?.action === "tolak" ? "Tolak catatan" : "Batalkan catatan"
        }
        description={
          dialog?.action === "tolak"
            ? "Catatan ditolak tidak dihitung. Petugas bisa mengajukan koreksi."
            : "Catatan dibatalkan tidak dihitung di laporan dan neraca. Riwayatnya tetap tersimpan; tidak bisa dibatalkan ulang."
        }
        confirmLabel={dialog?.action === "tolak" ? "Tolak" : "Batalkan catatan"}
        onConfirm={async (reason) =>
          dialog ? run(dialog.action, dialog.items, reason) : false
        }
      />
    </div>
  );
}

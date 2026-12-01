"use client";

import { PencilLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { requestCorrectionAction } from "@/app/app/catatan/actions";
import { MethodToggle } from "@/components/capture/pickers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type { MeasureMethod } from "@/lib/intake";
import { CORRECTION_SCHEMAS, type CorrectableType } from "@/lib/records";
import { formatKg, parseKg } from "@/lib/weight";
import { type RecordItemData, RecordText } from "./record-item";

const kgOf = (v: unknown) => (typeof v === "number" ? formatKg(v) : "");

/** Propose new values for a synced record; the PJ decides (PRD FK09). */
export function CorrectionDialog({
  item,
  categories,
}: {
  item: RecordItemData & { type: CorrectableType };
  categories: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const v = item.values;
  const [open, setOpen] = useState(false);
  const [gross, setGross] = useState(kgOf(v.grossDag));
  const [tare, setTare] = useState(kgOf(v.tareDag));
  const [weight, setWeight] = useState(kgOf(v.weightDag));
  const [categoryId, setCategoryId] = useState(String(v.categoryId ?? ""));
  const [method, setMethod] = useState<MeasureMethod>(
    (v.method as MeasureMethod) ?? "ditimbang",
  );
  const [note, setNote] = useState(String(v.note ?? ""));
  const [lossReason, setLossReason] = useState(String(v.reason ?? ""));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  function proposal(): Record<string, unknown> | string {
    const num = (s: string) =>
      s.trim() === "" ? Number.NaN : (parseKg(s) ?? Number.NaN);
    switch (item.type) {
      case "intake":
        return {
          grossDag: num(gross),
          tareDag: tare.trim() === "" ? 0 : num(tare),
          categoryId,
          method,
          note: note.trim() || null,
        };
      case "loss":
        return { weightDag: num(weight), method, reason: lossReason };
      default:
        return { weightDag: num(weight), method, note: note.trim() || null };
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const proposed = proposal();
    if (typeof proposed === "string") return setError(proposed);
    const parsed = CORRECTION_SCHEMAS[item.type].safeParse(proposed);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return setError(
        issue.code === "invalid_type"
          ? "Isi angka kg (maks. 2 desimal)."
          : issue.message,
      );
    }
    if (reason.trim().length < 3) return setError("Tulis alasan koreksi.");
    setBusy(true);
    const result = await requestCorrectionAction({
      type: item.type,
      id: item.id,
      proposed: parsed.data,
      reason: reason.trim(),
    });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    toast.success(result.message);
    setOpen(false);
    startTransition(() => router.refresh());
  }

  const kgField = (
    id: string,
    label: string,
    value: string,
    set: (v: string) => void,
  ) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label} (kg)</Label>
      <Input
        id={id}
        inputMode="decimal"
        value={value}
        onChange={(e) =>
          set(e.target.value.replace(/[^\d.,]/g, "").slice(0, 10))
        }
        className="font-mono"
      />
    </div>
  );

  return (
    <>
      <Button size="sm" variant="neutral" onClick={() => setOpen(true)}>
        <PencilLine aria-hidden /> Ajukan koreksi
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <div className="pr-10">
            <DialogTitle>Ajukan koreksi</DialogTitle>
            <DialogDescription>
              Catatan tidak langsung berubah. PJ menyetujui atau menolak; versi
              lama tetap tersimpan.
            </DialogDescription>
          </div>
          <div className="rounded-md border-2 border-ink bg-white p-3">
            <RecordText item={item} />
          </div>
          <form className="grid gap-4" onSubmit={submit}>
            {item.type === "intake" ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {kgField("fix-gross", "Berat kotor", gross, setGross)}
                  {kgField("fix-tare", "Tara", tare, setTare)}
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="fix-category">Kategori</Label>
                  <NativeSelect
                    id="fix-category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    {categories.map((c) => (
                      <NativeSelectOption key={c.id} value={c.id}>
                        {c.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
              </>
            ) : (
              kgField("fix-weight", "Berat", weight, setWeight)
            )}
            <MethodToggle value={method} onChange={setMethod} />
            {item.type === "loss" ? (
              <div className="flex flex-col gap-1">
                <Label htmlFor="fix-loss-reason">Alasan susut</Label>
                <Input
                  id="fix-loss-reason"
                  value={lossReason}
                  onChange={(e) => setLossReason(e.target.value)}
                  maxLength={200}
                />
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <Label htmlFor="fix-note">Catatan</Label>
                <Input
                  id="fix-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={500}
                />
              </div>
            )}
            <div className="flex flex-col gap-1">
              <Label htmlFor="fix-reason">Alasan koreksi</Label>
              <textarea
                id="fix-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={300}
                rows={2}
                placeholder="mis. salah baca timbangan"
                className="rounded-md border-2 border-ink bg-white px-3 py-2 outline-none focus-visible:shadow-brutal-sm"
              />
            </div>
            {error && (
              <p
                role="alert"
                className="text-sm font-medium text-destructive-text"
              >
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="neutral"
                onClick={() => setOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Mengirim…" : "Kirim koreksi"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

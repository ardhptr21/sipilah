"use client";

import { Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";

type ActionState = { ok: boolean; message: string } | null;

/**
 * "Hapus" with a confirmation dialog, for items that can also be deactivated.
 * The server refuses while anything still uses the item and says so; the
 * dialog explains that up front so nobody expects history to disappear.
 */
export function DeleteButton({
  action,
  fields,
  itemName,
  label,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  /** Hidden form fields identifying the item (e.g. kind + id). */
  fields: Record<string, string>;
  itemName: string;
  /** Show a text button instead of an icon button. */
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  // Toast from inside the action: after a successful delete the list
  // re-renders without this item, so an effect here would never run.
  const [, formAction, pending] = useActionState(
    async (prev: ActionState, formData: FormData) => {
      const result = await action(prev, formData);
      if (result?.ok) {
        toast.success(result.message);
        setOpen(false);
      } else if (result) {
        toast.error(result.message);
      }
      return result;
    },
    null,
  );

  return (
    <>
      {label ? (
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() => setOpen(true)}
        >
          <Trash2 aria-hidden /> {label}
        </Button>
      ) : (
        <Button
          type="button"
          size="icon-sm"
          variant="destructive"
          onClick={() => setOpen(true)}
          aria-label={`Hapus ${itemName}`}
          title="Hapus"
        >
          <Trash2 aria-hidden />
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <div className="pr-10">
            <DialogTitle>Hapus {itemName}?</DialogTitle>
            <DialogDescription>
              Dihapus permanen dan tidak bisa dikembalikan. Hanya bisa jika
              belum dipakai catatan atau data lain; kalau sudah dipakai,
              nonaktifkan saja. Penghapusan tercatat di jejak audit.
            </DialogDescription>
          </div>
          <form action={formAction}>
            {Object.entries(fields).map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" variant="destructive" disabled={pending}>
                <Trash2 aria-hidden /> {pending ? "Menghapus…" : "Hapus"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Camera, Check, Loader, RotateCw, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { PhotoDialog } from "@/components/delivery/photo-dialog";
import { Button } from "@/components/ui/button";
import type { ProofEntity } from "@/lib/attachments";
import { localDb } from "@/offline/db";
import { queueProofPhoto } from "@/offline/photos";
import { retryPhoto, syncNow } from "@/offline/sync-engine";

/**
 * Optional proof photo inside a capture form (PRD §11.4). Holds the picked file
 * until the form saves; the form then queues it with `queueProofPhoto`.
 */
export function PhotoField({
  label,
  file,
  onChange,
}: {
  label: string;
  file: File | null;
  onChange: (file: File | null) => void;
}) {
  const id = useId();
  const [preview, setPreview] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-base font-medium">
        {label}{" "}
        <span className="font-normal text-muted-foreground">
          (opsional, boleh menyusul)
        </span>
      </span>
      {preview ? (
        <div className="flex items-center gap-3 rounded-md border-2 border-ink bg-white p-2">
          <button
            type="button"
            onClick={() => setZoom(true)}
            aria-label="Perbesar foto"
            className="shrink-0 rounded-sm outline-none focus-visible:outline-3 focus-visible:outline-ring"
          >
            {/* biome-ignore lint/performance/noImgElement: local blob preview */}
            <img
              src={preview}
              alt="Pratinjau foto bukti"
              className="size-20 rounded-sm border-2 border-ink object-cover"
            />
          </button>
          <PhotoDialog
            open={zoom}
            onOpenChange={setZoom}
            title="Pratinjau foto bukti"
            description="Belum terkirim. Dikirim setelah catatan tersinkron."
            sources={[preview]}
          />
          <p className="flex-1 text-sm">
            Foto siap. Dikirim setelah catatan tersinkron.
          </p>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Hapus foto"
            onClick={() => onChange(null)}
          >
            <X aria-hidden />
          </Button>
        </div>
      ) : (
        <label
          htmlFor={id}
          className="flex h-14 cursor-pointer items-center justify-center gap-2 rounded-md border-2 border-dashed border-ink bg-white font-heading font-bold hover:bg-muted has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-ring"
        >
          <Camera aria-hidden className="size-5" /> Ambil foto
          <input
            id={id}
            data-testid="photo-input"
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              onChange(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
        </label>
      )}
    </div>
  );
}

/** Queue the picked photo for a just-saved record; never fails the save itself. */
export async function queuePickedPhoto(
  userId: string,
  entity: ProofEntity,
  entityId: string,
  file: File | null,
) {
  if (!file) return;
  try {
    await queueProofPhoto(userId, entity, entityId, file);
  } catch {
    toast.error("Foto tidak bisa diproses", {
      description: "Catatan tetap tersimpan. Unggah bukti nanti di Konfirmasi.",
    });
  }
}

/**
 * "Unggah bukti" for a record already on the server (proof later, without a new
 * transaction). Shows this device's upload state for that record.
 */
export function ProofUploadButton({
  userId,
  entity,
  entityId,
}: {
  userId: string;
  entity: ProofEntity;
  entityId: string;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  // Server HTML renders the input disabled: a photo picked before hydration
  // would be dropped silently, so it only becomes usable once React is live.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const local = useLiveQuery(
    () => localDb.attachments.where("entityId").equals(entityId).last(),
    [entityId],
  );

  if (local?.status === "menunggu_unggah") {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-bold">
        <Loader aria-hidden className="size-4 motion-safe:animate-spin" />
        Mengunggah bukti…
      </span>
    );
  }
  if (local?.status === "terunggah") {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-bold">
        <Check aria-hidden className="size-4" /> Bukti terunggah
      </span>
    );
  }
  if (local?.status === "gagal") {
    return (
      <span className="inline-flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium text-destructive-text">
          {local.error ?? "Gagal mengunggah."}
        </span>
        <Button
          type="button"
          size="sm"
          variant="neutral"
          onClick={() => void retryPhoto(userId, local.id)}
        >
          <RotateCw aria-hidden /> Coba lagi
        </Button>
      </span>
    );
  }

  return (
    <label
      htmlFor={id}
      className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border-2 border-ink bg-white px-3 text-sm font-bold hover:bg-muted has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-ring"
    >
      <Camera aria-hidden className="size-4" />
      {busy ? "Memproses…" : "Unggah bukti"}
      <input
        id={id}
        data-testid="proof-upload-input"
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        disabled={busy || !hydrated}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          try {
            await queueProofPhoto(userId, entity, entityId, file);
            void syncNow(userId);
          } catch {
            toast.error("Foto tidak bisa diproses. Coba foto lain.");
          } finally {
            setBusy(false);
          }
        }}
      />
    </label>
  );
}

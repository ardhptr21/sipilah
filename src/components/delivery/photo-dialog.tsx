"use client";

import { ChevronLeft, ChevronRight, ImageOff, Images } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Photo viewer in a modal (stays on the page; no new tab). Works for server
 * photos (`/api/lampiran/[id]`) and local blob previews alike.
 */
export function PhotoDialog({
  open,
  onOpenChange,
  title,
  description,
  sources,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  sources: string[];
}) {
  const [index, setIndex] = useState(0);
  const current = Math.min(index, sources.length - 1);
  const many = sources.length > 1;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setIndex(0);
      }}
    >
      <DialogContent className="gap-3 sm:max-w-2xl">
        <div className="pr-10">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={description ? "" : "sr-only"}>
            {description ?? "Pratinjau foto bukti"}
          </DialogDescription>
        </div>
        {sources[current] && (
          // key: reset the loading state whenever the photo changes
          <Photo key={sources[current]} src={sources[current]} />
        )}
        {many && (
          <div className="flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="neutral"
              size="sm"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              disabled={current === 0}
            >
              <ChevronLeft aria-hidden /> Sebelumnya
            </Button>
            <span className="font-mono text-sm" aria-live="polite">
              Foto {current + 1} dari {sources.length}
            </span>
            <Button
              type="button"
              variant="neutral"
              size="sm"
              onClick={() =>
                setIndex((i) => Math.min(sources.length - 1, i + 1))
              }
              disabled={current === sources.length - 1}
            >
              Berikutnya <ChevronRight aria-hidden />
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Photo({ src }: { src: string }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  return (
    <div className="relative grid min-h-64 place-items-center overflow-hidden rounded-md border-2 border-ink bg-ink/5">
      {state === "loading" && (
        <Skeleton className="absolute inset-0 rounded-none" />
      )}
      {state === "error" ? (
        <p className="flex flex-col items-center gap-2 p-8 text-center text-sm">
          <ImageOff aria-hidden className="size-8" />
          Foto tidak bisa dimuat. Periksa koneksi lalu coba lagi.
        </p>
      ) : (
        // biome-ignore lint/performance/noImgElement: permission-checked API stream / local blob, not optimizable
        <img
          src={src}
          alt="Foto bukti"
          data-testid="proof-photo"
          onLoad={() => setState("ready")}
          onError={() => setState("error")}
          className={`max-h-[70dvh] w-full object-contain ${state === "ready" ? "" : "opacity-0"}`}
        />
      )}
    </div>
  );
}

/** "Lihat bukti" button that opens the record's stored photos in a modal. */
export function ProofViewer({
  attachmentIds,
  title,
}: {
  attachmentIds: string[];
  title: string;
}) {
  const [open, setOpen] = useState(false);
  if (attachmentIds.length === 0) return null;
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="neutral"
        onClick={() => setOpen(true)}
      >
        <Images aria-hidden />
        Lihat bukti
        {attachmentIds.length > 1 && ` (${attachmentIds.length})`}
      </Button>
      <PhotoDialog
        open={open}
        onOpenChange={setOpen}
        title={`Bukti · ${title}`}
        sources={attachmentIds.map((id) => `/api/lampiran/${id}`)}
      />
    </>
  );
}

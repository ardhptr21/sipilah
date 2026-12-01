"use client";

import { cn } from "cn";
import { AlertTriangle, Check, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import type { SyncEntity } from "@/lib/sync-protocol";
import { localDb, type OutboxItem } from "@/offline/db";
import { UNDO_WINDOW_MS, undoRecord } from "@/offline/sync-engine";

// Building blocks shared by the offline capture forms (PRD §15.7): big targets,
// native inputs, one visible error per field.

/**
 * "Saved" toast with a Batalkan action for the undo window: takes the record
 * back while it is still only on this device.
 */
export function toastSaved(
  saved: OutboxItem,
  title: string,
  options: { description?: string; onUndone?: () => void } = {},
) {
  toast.success(title, {
    description: options.description,
    duration: UNDO_WINDOW_MS,
    action: {
      label: "Batalkan",
      onClick: async () => {
        if (await undoRecord(saved.opId)) {
          toast("Dibatalkan. Catatan tidak jadi dikirim.");
          options.onUndone?.();
        } else {
          toast.error("Sudah terkirim. Ajukan koreksi di Catatan saya.");
        }
      },
    },
  });
}

export function FormCard({
  formRef,
  onSubmit,
  children,
}: {
  formRef?: React.Ref<HTMLFormElement>;
  onSubmit: (event: React.FormEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-6 rounded-md border-3 border-ink bg-card p-5 shadow-brutal md:p-6"
    >
      {children}
    </form>
  );
}

export function FieldError({ id, error }: { id?: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={id} className="text-sm font-medium text-destructive-text">
      {error}
    </p>
  );
}

/** Shown only when the user records for more than one TPS 3R. */
export function FacilitySelect({
  facilities,
  value,
  onChange,
}: {
  facilities: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  if (facilities.length < 2) return null;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="facility" className="text-base">
        TPS 3R
      </Label>
      <NativeSelect
        id="facility"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {facilities.map((f) => (
          <NativeSelectOption key={f.id} value={f.id}>
            {f.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

export function NoteField({
  value,
  onChange,
  label = "Catatan",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="note" className="text-base">
        {label}{" "}
        <span className="font-normal text-muted-foreground">(opsional)</span>
      </Label>
      <textarea
        id="note"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={500}
        rows={2}
        className="rounded-md border-2 border-ink bg-white px-3 py-2 text-base outline-none focus-visible:shadow-brutal-sm"
      />
    </div>
  );
}

export type TileOption = {
  id: string;
  label: string;
  sub?: string;
  /** Per-option icon; falls back to the list's `icon`. */
  icon?: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
};

/** Big radio tiles (native inputs, visually hidden) for short master-data lists. */
export function OptionTiles({
  legend,
  name,
  options,
  value,
  onChange,
  icon: Icon,
  selectedClass = "bg-secondary",
  testId,
  error,
  empty,
}: {
  legend: string;
  name: string;
  options: TileOption[];
  value: string;
  onChange: (id: string) => void;
  icon?: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  selectedClass?: string;
  testId?: string;
  error?: string;
  empty: string;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-base font-medium">{legend}</legend>
      {options.length === 0 ? (
        <p className="rounded-md border-2 border-dashed border-ink/40 p-4 text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {options.map((o) => {
            const selected = o.id === value;
            return (
              <label
                key={o.id}
                data-testid={testId}
                className={cn(
                  "relative flex min-h-16 cursor-pointer items-center gap-3 rounded-md border-2 border-ink p-3 transition-transform duration-100 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring motion-reduce:transition-none",
                  selected
                    ? cn(
                        "translate-x-[3px] translate-y-[3px] shadow-none ring-3 ring-ink ring-offset-2",
                        selectedClass,
                      )
                    : "bg-white shadow-brutal hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-brutal-sm",
                )}
              >
                <input
                  type="radio"
                  name={name}
                  value={o.id}
                  checked={selected}
                  onChange={() => onChange(o.id)}
                  className="sr-only"
                />
                {(() => {
                  const OptionIcon = o.icon ?? Icon;
                  return OptionIcon ? (
                    <OptionIcon aria-hidden className="size-6 shrink-0" />
                  ) : null;
                })()}
                <span className="flex min-w-0 flex-col">
                  <span className="font-heading leading-tight font-bold">
                    {o.label}
                  </span>
                  {o.sub && <span className="font-mono text-xs">{o.sub}</span>}
                </span>
                {selected && (
                  <Check
                    aria-hidden
                    className="absolute top-1.5 right-1.5 size-4"
                  />
                )}
              </label>
            );
          })}
        </div>
      )}
      <FieldError error={error} />
    </fieldset>
  );
}

export function DuplicateWarning({ summary }: { summary: string | null }) {
  if (!summary) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-md border-2 border-ink bg-secondary p-4"
    >
      <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0" />
      <p className="text-sm">
        <strong>Mirip catatan sebelumnya</strong> ({summary}) dalam 10 menit
        terakhir. Jika ini catatan berbeda, tekan simpan sekali lagi.
      </p>
    </div>
  );
}

export function FormError({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="rounded-md border-2 border-ink bg-destructive/15 p-3 text-sm font-medium text-destructive-text"
    >
      {error}
    </p>
  );
}

export function SaveButton({
  saving,
  duplicate,
  disabled,
  label = "Simpan",
}: {
  saving: boolean;
  duplicate?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <Button type="submit" size="lg" disabled={saving || disabled}>
      <Save aria-hidden />
      {saving ? "Menyimpan…" : duplicate ? "Tetap simpan" : label}
    </Button>
  );
}

/** Generic form-shaped placeholder while master data loads. */
export function CaptureFormSkeleton({ blocks = 4 }: { blocks?: number }) {
  return (
    <output
      aria-live="polite"
      className="block rounded-md border-3 border-ink/15 bg-card p-5 md:p-6"
    >
      <span className="sr-only">Memuat formulir…</span>
      <Skeleton className="h-5 w-28" />
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
      {Array.from({ length: blocks }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
        <Skeleton key={i} className="mt-6 h-14" />
      ))}
    </output>
  );
}

export const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

/** This user's outbox items of one type created in the last 10 minutes. */
export function recentOutbox(
  userId: string,
  entity: SyncEntity,
): Promise<OutboxItem[]> {
  const since = Date.now() - DUPLICATE_WINDOW_MS;
  return localDb.outbox
    .where("userId")
    .equals(userId)
    .filter(
      (item) =>
        item.entity === entity && new Date(item.createdAt).getTime() >= since,
    )
    .toArray();
}

/** Map zod issues onto known field keys; anything else becomes the form error. */
export function collectIssues<K extends string>(
  issues: { path: PropertyKey[]; message: string }[],
  keys: readonly K[],
  into: Partial<Record<K | "form", string>>,
) {
  for (const issue of issues) {
    const key = String(issue.path[0]);
    if ((keys as readonly string[]).includes(key))
      into[key as K] ??= issue.message;
    else into.form ??= issue.message;
  }
  return into;
}

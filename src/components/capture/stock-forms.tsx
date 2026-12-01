"use client";

import { cn } from "cn";
import { useState } from "react";
import { v7 as uuidv7 } from "uuid";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTime } from "@/lib/format";
import type { MeasureMethod } from "@/lib/intake";
import {
  BUCKET_LABEL,
  type LossPayload,
  lossPayloadSchema,
  type StockBucket,
  type StockLine,
  stockCountPayloadSchema,
} from "@/lib/stock";
import { formatKg, parseKg } from "@/lib/weight";
import { enqueueRecord } from "@/offline/sync-engine";
import { KgInput, processName, useOpenBatches } from "./batch-workspace";
import {
  CaptureFormSkeleton,
  collectIssues,
  FacilitySelect,
  FieldError,
  FormCard,
  FormError,
  NoteField,
  SaveButton,
  toastSaved,
} from "./form-parts";
import { MethodToggle } from "./pickers";
import { MasterMissing, useMasterData } from "./use-master-data";
import { WeightInput } from "./weight-input";

type Facility = { id: string; name: string };

/** One countable row: a bucket plus what it refers to. */
type Row = {
  key: string;
  bucket: StockBucket;
  label: string;
  sub?: string;
  categoryId?: string;
  productTypeId?: string;
  batchId?: string;
};

/**
 * Stok opname (PRD §7.4): a physical count of every bucket at one moment, the
 * anchor for the mass balance. Blank = 0 kg; only non-zero rows are sent.
 */
export function StockCountForm({
  userId,
  facilities,
}: {
  userId: string;
  facilities: Facility[];
}) {
  const state = useMasterData(userId);
  const master = state.status === "ready" ? state.master : undefined;
  const openBatches = useOpenBatches(userId, master);
  const [facilityId, setFacilityId] = useState(facilities[0]?.id ?? "");
  const [values, setValues] = useState<Record<string, string>>({});
  const [method, setMethod] = useState<MeasureMethod>("perkiraan");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  if (state.status === "loading" || (master && !openBatches)) {
    return <CaptureFormSkeleton blocks={6} />;
  }
  if (!master) return <MasterMissing what="kategori dan produk" />;

  const rows: Row[] = [
    ...master.categories.map((c) => ({
      key: `bahan:${c.id}`,
      bucket: "bahan" as const,
      label: c.name,
      categoryId: c.id,
    })),
    ...(openBatches ?? [])
      .filter((b) => b.facilityId === facilityId)
      .map((b) => ({
        key: `proses:${b.id}`,
        bucket: "proses" as const,
        label: processName(master, b.processTypeId),
        sub: `mulai ${formatDateTime(b.startedAt)} · bahan ${formatKg(b.inputDag)} kg`,
        batchId: b.id,
      })),
    ...master.productTypes.map((p) => ({
      key: `produk:${p.id}`,
      bucket: "produk" as const,
      label: p.name,
      productTypeId: p.id,
    })),
    { key: "residu", bucket: "residu", label: "Residu" },
  ];

  const parsedRows = rows.map((r) => {
    const raw = values[r.key]?.trim() ?? "";
    return { row: r, dag: raw === "" ? 0 : parseKg(raw) };
  });
  const invalid = parsedRows.filter((p) => p.dag === null);
  const total = parsedRows.reduce((s, p) => s + (p.dag ?? 0), 0);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (invalid.length > 0) {
      setError(`Periksa angka: ${invalid.map((i) => i.row.label).join(", ")}.`);
      return;
    }
    const lines: StockLine[] = parsedRows
      .filter((p) => (p.dag ?? 0) > 0)
      .map(({ row, dag }) => ({
        bucket: row.bucket,
        categoryId: row.categoryId ?? null,
        productTypeId: row.productTypeId ?? null,
        batchId: row.batchId ?? null,
        weightDag: dag ?? 0,
        method,
      }));
    const parsed = stockCountPayloadSchema.safeParse({
      id: uuidv7(),
      facilityId,
      occurredAt: new Date().toISOString(),
      lines,
      note: note.trim() || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setSaving(true);
    try {
      const summary = `${formatKg(total)} kg di ${lines.length} baris`;
      const saved = await enqueueRecord(
        userId,
        "stock_count",
        parsed.data,
        summary,
      );
      toastSaved(saved, "Stok opname tersimpan di perangkat", {
        description: summary,
      });
      setValues({});
      setNote("");
      setError(undefined);
    } catch {
      setError("Gagal menyimpan di perangkat.");
    } finally {
      setSaving(false);
    }
  }

  const buckets: StockBucket[] = ["bahan", "proses", "produk", "residu"];

  return (
    <FormCard onSubmit={onSubmit}>
      <FacilitySelect
        facilities={facilities}
        value={facilityId}
        onChange={setFacilityId}
      />
      <p className="text-sm text-muted-foreground">
        Hitung atau perkirakan semua stok yang ada sekarang. Kolom kosong
        dihitung 0 kg.
      </p>
      {buckets.map((bucket) => {
        const bucketRows = rows.filter((r) => r.bucket === bucket);
        return (
          <fieldset key={bucket} className="flex flex-col gap-2">
            <legend className="mb-2 font-heading text-lg font-bold">
              {BUCKET_LABEL[bucket]}
            </legend>
            {bucketRows.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Tidak ada batch berjalan.
              </p>
            ) : (
              <ul className="flex flex-col divide-y-2 divide-ink/10 rounded-md border-2 border-ink bg-white">
                {bucketRows.map((r, i) => (
                  <li
                    key={r.key}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <label
                      htmlFor={`stock-${bucket}-${i}`}
                      className="min-w-0 flex-1"
                    >
                      <span className="block font-bold">{r.label}</span>
                      {r.sub && (
                        <span className="block font-mono text-xs text-muted-foreground">
                          {r.sub}
                        </span>
                      )}
                    </label>
                    <KgInput
                      id={`stock-${bucket}-${i}`}
                      label={`${BUCKET_LABEL[bucket]}: ${r.label}`}
                      value={values[r.key] ?? ""}
                      onChange={(v) =>
                        setValues((prev) => ({ ...prev, [r.key]: v }))
                      }
                      invalid={invalid.some((x) => x.row.key === r.key)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </fieldset>
        );
      })}
      <MethodToggle value={method} onChange={setMethod} />
      <p
        className={cn(
          "rounded-md border-3 border-ink px-4 py-3 font-heading font-bold",
          "bg-primary",
        )}
      >
        Total stok: <span className="font-mono">{formatKg(total)} kg</span>
      </p>
      <NoteField value={note} onChange={setNote} />
      <FormError error={error} />
      <SaveButton saving={saving} label="Simpan stok opname" />
    </FormCard>
  );
}

const LOSS_REASONS = [
  "Susut kadar air",
  "Tumpah saat dipindah",
  "Rusak / busuk",
  "Terbakar",
];

/** Susut (PRD §7.3): always explicit with a reason, never auto-filled. */
export function LossForm({
  userId,
  facilities,
}: {
  userId: string;
  facilities: Facility[];
}) {
  const [facilityId, setFacilityId] = useState(facilities[0]?.id ?? "");
  const [weight, setWeight] = useState("");
  const [method, setMethod] = useState<MeasureMethod>("perkiraan");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<
    Partial<Record<"weightDag" | "reason" | "form", string>>
  >({});
  const [saving, setSaving] = useState(false);
  const weightDag = parseKg(weight);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    const next: typeof errors = {};
    if (weight.trim() !== "" && weightDag === null) {
      next.weightDag = "Angka kg, maksimal 2 desimal.";
    }
    const parsed = lossPayloadSchema.safeParse({
      id: uuidv7(),
      facilityId,
      occurredAt: new Date().toISOString(),
      weightDag: weight.trim() === "" ? Number.NaN : (weightDag ?? -1),
      method,
      reason,
    } satisfies LossPayload);
    if (!parsed.success) {
      collectIssues(parsed.error.issues, ["weightDag", "reason"], next);
    }
    setErrors(next);
    if (Object.keys(next).length > 0 || !parsed.success) return;
    setSaving(true);
    try {
      const summary = `${formatKg(parsed.data.weightDag)} kg · ${parsed.data.reason}`;
      const saved = await enqueueRecord(userId, "loss", parsed.data, summary);
      toastSaved(saved, "Susut tersimpan di perangkat", {
        description: summary,
      });
      setWeight("");
      setReason("");
    } catch {
      setErrors({ form: "Gagal menyimpan di perangkat." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormCard onSubmit={onSubmit}>
      <FacilitySelect
        facilities={facilities}
        value={facilityId}
        onChange={setFacilityId}
      />
      <WeightInput
        id="weight"
        label="Berat susut"
        value={weight}
        onChange={setWeight}
        error={errors.weightDag}
      />
      <MethodToggle value={method} onChange={setMethod} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="reason" className="text-base">
          Alasan
        </Label>
        <Input
          id="reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={200}
          aria-invalid={Boolean(errors.reason) || undefined}
        />
        <div className="flex flex-wrap gap-2">
          {LOSS_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReason(r)}
              className="rounded-sm border-2 border-ink bg-white px-2 py-1 text-sm font-bold hover:bg-muted"
            >
              {r}
            </button>
          ))}
        </div>
        <FieldError error={errors.reason} />
      </div>
      <FormError error={errors.form} />
      <SaveButton saving={saving} label="Simpan susut" />
    </FormCard>
  );
}

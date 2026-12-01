"use client";

import { cn } from "cn";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Cog, Flag, Play, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { v7 as uuidv7 } from "uuid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  type BatchFinishPayload,
  type BatchStartPayload,
  batchFinishPayloadSchema,
  batchStartPayloadSchema,
  MAX_BATCH_LINES,
} from "@/lib/batch";
import { formatDateTime } from "@/lib/format";
import type { MeasureMethod } from "@/lib/intake";
import type { MasterData, OpenBatch } from "@/lib/sync-protocol";
import { formatKg, parseKg } from "@/lib/weight";
import { localDb } from "@/offline/db";
import { enqueueRecord } from "@/offline/sync-engine";
import {
  CaptureFormSkeleton,
  FacilitySelect,
  FieldError,
  FormCard,
  FormError,
  NoteField,
  OptionTiles,
  SaveButton,
  toastSaved,
} from "./form-parts";
import { MethodToggle } from "./pickers";
import { MasterMissing, useMasterData } from "./use-master-data";

type Facility = { id: string; name: string };
type Mode =
  | { kind: "list" }
  | { kind: "start" }
  | { kind: "finish"; batch: OpenBatch };
type Line = { key: string; refId: string; kg: string };

const newLine = (): Line => ({ key: uuidv7(), refId: "", kg: "" });

/**
 * Pengolahan (PRD FK03): list of running batches, start a batch, finish one.
 * All offline. Open batches = server list + starts still in this device's
 * outbox, minus batches this device already finished.
 */
export function BatchWorkspace({
  userId,
  facilities,
}: {
  userId: string;
  facilities: Facility[];
}) {
  const state = useMasterData(userId);
  const master = state.status === "ready" ? state.master : undefined;
  const [mode, setMode] = useState<Mode>({ kind: "list" });

  const openBatches = useOpenBatches(userId, master);

  if (state.status === "loading" || (master && !openBatches)) {
    return <CaptureFormSkeleton blocks={3} />;
  }
  if (!master) return <MasterMissing what="jenis proses dan produk" />;

  const back = () => setMode({ kind: "list" });

  if (mode.kind === "start") {
    return (
      <StartForm
        userId={userId}
        facilities={facilities}
        master={master}
        onDone={back}
      />
    );
  }
  if (mode.kind === "finish") {
    return (
      <FinishForm
        userId={userId}
        master={master}
        batch={mode.batch}
        onDone={back}
      />
    );
  }

  const facilityIds = new Set(facilities.map((f) => f.id));
  const visible = (openBatches ?? []).filter((b) =>
    facilityIds.has(b.facilityId),
  );

  return (
    <div className="flex flex-col gap-6">
      <Button size="lg" onClick={() => setMode({ kind: "start" })}>
        <Play aria-hidden /> Mulai batch baru
      </Button>
      <section>
        <h2 className="mb-3 text-xl">Batch berjalan ({visible.length})</h2>
        {visible.length === 0 ? (
          <p className="rounded-md border-2 border-dashed border-ink/40 p-6 text-center text-muted-foreground">
            Tidak ada batch berjalan.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {visible.map((b) => (
              <li
                key={b.id}
                data-testid="open-batch"
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border-3 border-ink bg-card p-4 shadow-brutal-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-md border-2 border-ink bg-accent">
                    <Cog aria-hidden className="size-5" />
                  </span>
                  <div>
                    <p className="font-heading font-bold">
                      {processName(master, b.processTypeId)} ·{" "}
                      {formatKg(b.inputDag)} kg
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">
                      Mulai {formatDateTime(b.startedAt)}
                    </p>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => setMode({ kind: "finish", batch: b })}
                >
                  <Flag aria-hidden /> Selesaikan
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/**
 * Running batches as this device sees them: the server list plus starts still in
 * the outbox, minus batches finished on this device. `undefined` while loading.
 */
export function useOpenBatches(
  userId: string,
  master: MasterData | undefined,
): OpenBatch[] | undefined {
  const local = useLiveQuery(async () => {
    const items = await localDb.outbox
      .where("userId")
      .equals(userId)
      .filter(
        (i) =>
          (i.entity === "batch_start" || i.entity === "batch_finish") &&
          i.status !== "needs_review",
      )
      .toArray();
    return {
      starts: items
        .filter((i) => i.entity === "batch_start")
        .map((i) => i.payload as BatchStartPayload),
      finished: new Set(
        items.filter((i) => i.entity === "batch_finish").map((i) => i.entityId),
      ),
    };
  }, [userId]);

  return useMemo(() => {
    if (!master || !local) return undefined;
    const byId = new Map<string, OpenBatch>();
    for (const b of master.openBatches) byId.set(b.id, b);
    for (const s of local.starts) {
      if (byId.has(s.id)) continue;
      byId.set(s.id, {
        id: s.id,
        facilityId: s.facilityId,
        processTypeId: s.processTypeId,
        startedAt: s.occurredAt,
        inputDag: s.inputs.reduce((sum, i) => sum + i.weightDag, 0),
      });
    }
    return [...byId.values()]
      .filter((b) => !local.finished.has(b.id))
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  }, [master, local]);
}

export function processName(master: MasterData, id: string) {
  return master.processTypes.find((p) => p.id === id)?.name ?? "Proses";
}

/** Compact kg field for repeated lines. */
export function KgInput({
  id,
  value,
  onChange,
  label,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  label: string;
  invalid?: boolean;
}) {
  return (
    <div className="flex h-12 w-36 shrink-0 overflow-hidden rounded-md border-2 border-ink bg-white focus-within:shadow-brutal-sm">
      <input
        id={id}
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        value={value}
        aria-invalid={invalid || undefined}
        onChange={(e) =>
          onChange(e.target.value.replace(/[^\d.,]/g, "").slice(0, 10))
        }
        className="min-w-0 flex-1 bg-transparent px-3 font-mono text-lg font-bold outline-none aria-invalid:bg-destructive/15"
      />
      <span className="grid w-10 place-items-center border-l-2 border-ink bg-muted text-sm font-bold">
        kg
      </span>
    </div>
  );
}

/** Repeating "pick + kg" rows (inputs or products). */
function LineEditor({
  legend,
  lines,
  setLines,
  options,
  placeholder,
  idPrefix,
  addLabel,
  error,
}: {
  legend: string;
  lines: Line[];
  setLines: (lines: Line[]) => void;
  options: { id: string; name: string }[];
  placeholder: string;
  idPrefix: string;
  addLabel: string;
  error?: string;
}) {
  const update = (key: string, change: Partial<Line>) =>
    setLines(lines.map((l) => (l.key === key ? { ...l, ...change } : l)));
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-base font-medium">{legend}</legend>
      {lines.map((line, index) => (
        <div key={line.key} className="flex items-center gap-2">
          <NativeSelect
            aria-label={`${legend} ${index + 1}`}
            data-testid={`${idPrefix}-select`}
            className="min-w-0 flex-1"
            value={line.refId}
            onChange={(e) => update(line.key, { refId: e.target.value })}
          >
            <NativeSelectOption value="">{placeholder}</NativeSelectOption>
            {options.map((o) => (
              <NativeSelectOption key={o.id} value={o.id}>
                {o.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <KgInput
            id={`${idPrefix}-kg-${index}`}
            label={`Berat ${legend.toLowerCase()} ${index + 1}`}
            value={line.kg}
            onChange={(kg) => update(line.key, { kg })}
            invalid={line.kg !== "" && parseKg(line.kg) === null}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Hapus baris"
            disabled={lines.length === 1 && idPrefix === "input"}
            onClick={() => setLines(lines.filter((l) => l.key !== line.key))}
          >
            <X aria-hidden />
          </Button>
        </div>
      ))}
      {lines.length < MAX_BATCH_LINES && (
        <Button
          type="button"
          variant="neutral"
          className="self-start"
          onClick={() => setLines([...lines, newLine()])}
        >
          <Plus aria-hidden /> {addLabel}
        </Button>
      )}
      <FieldError error={error} />
    </fieldset>
  );
}

/** Parsed lines, or an error message for the first bad line. */
function readLines(lines: Line[], what: string) {
  const filled = lines.filter((l) => l.refId || l.kg.trim());
  const out: { refId: string; weightDag: number }[] = [];
  for (const l of filled) {
    if (!l.refId) return { error: `Pilih ${what} untuk setiap baris.` };
    const dag = parseKg(l.kg);
    if (dag === null || dag <= 0)
      return { error: `Isi berat ${what} (kg, maks. 2 desimal).` };
    out.push({ refId: l.refId, weightDag: dag });
  }
  return { lines: out };
}

function FormHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-xl">{title}</h2>
      <Button type="button" variant="ghost" onClick={onBack}>
        <ArrowLeft aria-hidden /> Kembali
      </Button>
    </div>
  );
}

function StartForm({
  userId,
  facilities,
  master,
  onDone,
}: {
  userId: string;
  facilities: Facility[];
  master: MasterData;
  onDone: () => void;
}) {
  const [facilityId, setFacilityId] = useState(facilities[0]?.id ?? "");
  const [processTypeId, setProcessTypeId] = useState("");
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [method, setMethod] = useState<MeasureMethod>("ditimbang");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{
    process?: string;
    inputs?: string;
    form?: string;
  }>({});
  const [saving, setSaving] = useState(false);

  const read = readLines(lines, "bahan");
  const total = read.lines?.reduce((s, l) => s + l.weightDag, 0) ?? 0;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (read.error) {
      setErrors({ inputs: read.error });
      return;
    }
    const parsed = batchStartPayloadSchema.safeParse({
      id: uuidv7(),
      facilityId,
      occurredAt: new Date().toISOString(),
      processTypeId,
      inputs: (read.lines ?? []).map((l) => ({
        categoryId: l.refId,
        weightDag: l.weightDag,
        method,
      })),
      note: note.trim() || null,
    });
    if (!parsed.success) {
      const next: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        if (key === "processTypeId") next.process ??= issue.message;
        else if (key === "inputs") next.inputs ??= issue.message;
        else next.form ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setSaving(true);
    try {
      const summary = `${processName(master, processTypeId)} · ${formatKg(total)} kg bahan`;
      const saved = await enqueueRecord(
        userId,
        "batch_start",
        parsed.data,
        summary,
      );
      toastSaved(saved, "Batch dimulai, tersimpan di perangkat", {
        description: summary,
      });
      onDone();
    } catch {
      setErrors({ form: "Gagal menyimpan di perangkat." });
      setSaving(false);
    }
  }

  return (
    <FormCard onSubmit={onSubmit}>
      <FormHeader title="Mulai batch" onBack={onDone} />
      <FacilitySelect
        facilities={facilities}
        value={facilityId}
        onChange={setFacilityId}
      />
      <OptionTiles
        legend="Jenis proses"
        name="process"
        testId="process-option"
        icon={Cog}
        selectedClass="bg-accent"
        options={master.processTypes.map((p) => ({ id: p.id, label: p.name }))}
        value={processTypeId}
        onChange={setProcessTypeId}
        error={errors.process}
        empty="Belum ada jenis proses. Minta penanggung jawab menambahkannya di Data master → Proses."
      />
      <LineEditor
        legend="Bahan"
        idPrefix="input"
        lines={lines}
        setLines={setLines}
        options={master.categories}
        placeholder="— kategori —"
        addLabel="Tambah bahan"
        error={errors.inputs}
      />
      <MethodToggle value={method} onChange={setMethod} />
      <p className="rounded-md border-3 border-ink bg-primary px-4 py-3 font-heading font-bold">
        Total bahan: <span className="font-mono">{formatKg(total)} kg</span>
      </p>
      <NoteField value={note} onChange={setNote} />
      <FormError error={errors.form} />
      <SaveButton saving={saving} label="Mulai batch" />
    </FormCard>
  );
}

function FinishForm({
  userId,
  master,
  batch,
  onDone,
}: {
  userId: string;
  master: MasterData;
  batch: OpenBatch;
  onDone: () => void;
}) {
  const [products, setProducts] = useState<Line[]>([newLine()]);
  const [residue, setResidue] = useState("");
  const [loss, setLoss] = useState("");
  const [reason, setReason] = useState("");
  const [method, setMethod] = useState<MeasureMethod>("ditimbang");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{
    products?: string;
    residue?: string;
    loss?: string;
    reason?: string;
    form?: string;
  }>({});
  const [saving, setSaving] = useState(false);

  const read = readLines(products, "produk");
  const productDag = read.lines?.reduce((s, l) => s + l.weightDag, 0) ?? 0;
  const residueDag = residue.trim() ? parseKg(residue) : 0;
  const lossDag = loss.trim() ? parseKg(loss) : 0;
  const remaining =
    batch.inputDag - productDag - (residueDag ?? 0) - (lossDag ?? 0);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    const next: typeof errors = {};
    if (read.error) next.products = read.error;
    if (residueDag === null) next.residue = "Angka kg, maksimal 2 desimal.";
    if (lossDag === null) next.loss = "Angka kg, maksimal 2 desimal.";
    if (lossDag && !reason.trim()) next.reason = "Tulis alasan susut.";
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    const parsed = batchFinishPayloadSchema.safeParse({
      id: batch.id,
      facilityId: batch.facilityId,
      occurredAt: new Date().toISOString(),
      products: (read.lines ?? []).map((l) => ({
        productTypeId: l.refId,
        weightDag: l.weightDag,
        method,
      })),
      residue: residueDag ? { weightDag: residueDag, method } : null,
      loss: lossDag
        ? { id: uuidv7(), weightDag: lossDag, method, reason: reason.trim() }
        : null,
      note: note.trim() || null,
    } satisfies BatchFinishPayload);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        if (key === "products") next.products ??= issue.message;
        else if (key === "loss") next.reason ??= issue.message;
        else next.form ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setSaving(true);
    try {
      const summary = `${processName(master, batch.processTypeId)} · ${formatKg(productDag)} kg produk`;
      const saved = await enqueueRecord(
        userId,
        "batch_finish",
        parsed.data,
        summary,
      );
      toastSaved(saved, "Batch selesai, tersimpan di perangkat", {
        description: summary,
      });
      onDone();
    } catch {
      setErrors({ form: "Gagal menyimpan di perangkat." });
      setSaving(false);
    }
  }

  return (
    <FormCard onSubmit={onSubmit}>
      <FormHeader title="Selesaikan batch" onBack={onDone} />
      <p className="rounded-md border-2 border-ink bg-muted p-3 text-sm">
        <strong>{processName(master, batch.processTypeId)}</strong> · mulai{" "}
        {formatDateTime(batch.startedAt)} · bahan{" "}
        <span className="font-mono font-bold">
          {formatKg(batch.inputDag)} kg
        </span>
      </p>
      <LineEditor
        legend="Produk"
        idPrefix="product"
        lines={products}
        setLines={setProducts}
        options={master.productTypes}
        placeholder="— jenis produk —"
        addLabel="Tambah produk"
        error={errors.products}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="residue-kg" className="text-base">
            Residu dari batch
          </Label>
          <KgInput
            id="residue-kg"
            label="Berat residu"
            value={residue}
            onChange={setResidue}
            invalid={Boolean(errors.residue)}
          />
          <FieldError error={errors.residue} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="loss-kg" className="text-base">
            Susut
          </Label>
          <KgInput
            id="loss-kg"
            label="Berat susut"
            value={loss}
            onChange={setLoss}
            invalid={Boolean(errors.loss)}
          />
          <FieldError error={errors.loss} />
        </div>
      </div>
      {(lossDag ?? 0) > 0 && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="loss-reason" className="text-base">
            Alasan susut
          </Label>
          <Input
            id="loss-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="susut kadar air"
            maxLength={200}
            aria-invalid={Boolean(errors.reason) || undefined}
          />
          <FieldError error={errors.reason} />
        </div>
      )}
      <MethodToggle value={method} onChange={setMethod} />
      <output
        aria-live="polite"
        data-testid="batch-remaining"
        className={cn(
          "flex flex-wrap items-baseline justify-between gap-2 rounded-md border-3 border-ink px-4 py-3",
          remaining === 0 ? "bg-primary" : "bg-secondary",
        )}
      >
        <span className="font-heading font-bold">Belum tercatat</span>
        <span className="font-mono text-2xl font-bold">
          {formatKg(remaining)} kg
        </span>
        {remaining !== 0 && (
          <span className="w-full text-sm">
            {remaining > 0
              ? "Sisa bahan tanpa catatan. Jika memang susut, isi Susut dengan alasannya; jangan diisi hanya agar pas."
              : "Hasil melebihi bahan. Periksa kembali angka timbangan."}
          </span>
        )}
      </output>
      <NoteField value={note} onChange={setNote} />
      <FormError error={errors.form} />
      <SaveButton saving={saving} label="Selesaikan batch" />
    </FormCard>
  );
}

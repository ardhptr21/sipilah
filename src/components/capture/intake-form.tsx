"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, Save, WifiOff } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { v7 as uuidv7 } from "uuid";
import { useOnline } from "@/components/sync/sync-status";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  type IntakePayload,
  intakePayloadSchema,
  type MeasureMethod,
} from "@/lib/intake";
import { formatKg, netDag, parseKg } from "@/lib/weight";
import { getMeta, localDb, setMeta } from "@/offline/db";
import { enqueueIntake, syncNow } from "@/offline/sync-engine";
import { CategoryPicker, MethodToggle } from "./pickers";
import { WeightInput } from "./weight-input";

const selectClass =
  "h-12 w-full rounded-md border-2 border-ink bg-white px-3 text-base outline-none focus-visible:shadow-brutal-sm";

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

const FIELD_KEYS = [
  "categoryId",
  "serviceAreaId",
  "grossDag",
  "tareDag",
] as const;
type FieldKey = (typeof FIELD_KEYS)[number];
type Errors = Partial<Record<FieldKey | "form", string>>;

/**
 * Penerimaan form (PRD FK02, §9.1). Works offline: master data comes from the
 * device cache and the record is saved to the outbox before anything is sent.
 */
export function IntakeForm({
  userId,
  facilities,
}: {
  userId: string;
  facilities: { id: string; name: string }[];
}) {
  const ref = useLiveQuery(() => localDb.ref.get(userId), [userId]);
  const loaded = ref !== undefined;
  const master = ref?.master;
  const online = useOnline();

  // First visit on this device: fetch master data, and keep retrying every 5 s
  // until it arrives (a single failed pull must not leave the form stuck).
  useEffect(() => {
    if (!loaded || master || !online) return;
    void syncNow(userId);
    const retry = window.setInterval(() => void syncNow(userId), 5000);
    return () => window.clearInterval(retry);
  }, [loaded, master, online, userId]);

  const [facilityId, setFacilityId] = useState(facilities[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [serviceAreaId, setServiceAreaId] = useState("");
  const [containerId, setContainerId] = useState("");
  const [gross, setGross] = useState("");
  const [tare, setTare] = useState("");
  const [method, setMethod] = useState<MeasureMethod>("ditimbang");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [duplicateOf, setDuplicateOf] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const areas = useMemo(
    () => master?.serviceAreas.filter((a) => a.facilityId === facilityId) ?? [],
    [master, facilityId],
  );

  // Restore last-used area/container (they rarely change between loads).
  useEffect(() => {
    if (!master) return;
    void (async () => {
      const lastArea = await getMeta<string>(`lastArea:${userId}`);
      const lastContainer = await getMeta<string>(`lastContainer:${userId}`);
      if (lastArea && areas.some((a) => a.id === lastArea)) {
        setServiceAreaId((v) => v || lastArea);
      }
      if (
        lastContainer &&
        master.containers.some((c) => c.id === lastContainer)
      ) {
        setContainerId((v) => {
          if (v) return v;
          const tareDag =
            master.containers.find((c) => c.id === lastContainer)?.tareDag ?? 0;
          setTare(formatKg(tareDag));
          return lastContainer;
        });
      }
    })();
  }, [master, areas, userId]);

  const grossDag = parseKg(gross);
  const tareDag = tare.trim() === "" ? 0 : parseKg(tare);
  const net =
    grossDag !== null && tareDag !== null ? netDag(grossDag, tareDag) : null;

  function chooseContainer(id: string) {
    setContainerId(id);
    const c = master?.containers.find((x) => x.id === id);
    setTare(c ? formatKg(c.tareDag) : "");
  }

  function resetLoad() {
    setGross("");
    setCategoryId(null);
    setNote("");
    setDuplicateOf(null);
    setErrors({});
    const container = master?.containers.find((c) => c.id === containerId);
    setTare(container ? formatKg(container.tareDag) : "");
  }

  async function findLocalDuplicate(payload: IntakePayload) {
    const since = Date.now() - DUPLICATE_WINDOW_MS;
    const recent = await localDb.outbox
      .where("userId")
      .equals(userId)
      .filter(
        (item) =>
          item.entity === "intake" &&
          new Date(item.createdAt).getTime() >= since,
      )
      .toArray();
    const net = payload.grossDag - payload.tareDag;
    return recent.find((item) => {
      const p = item.payload as IntakePayload;
      return (
        p.categoryId === payload.categoryId &&
        p.serviceAreaId === payload.serviceAreaId &&
        p.grossDag - p.tareDag === net
      );
    });
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;

    const next: Errors = {};
    if (!categoryId) next.categoryId = "Pilih kategori sampah.";
    if (!serviceAreaId) next.serviceAreaId = "Pilih wilayah asal.";
    if (gross.trim() === "") next.grossDag = "Isi berat kotor.";
    else if (grossDag === null) next.grossDag = "Angka kg, maksimal 2 desimal.";
    if (tareDag === null) next.tareDag = "Angka kg, maksimal 2 desimal.";

    const payload = {
      id: uuidv7(),
      facilityId,
      occurredAt: new Date().toISOString(),
      serviceAreaId,
      categoryId: categoryId ?? "",
      containerId: containerId || null,
      grossDag: grossDag ?? -1,
      tareDag: tareDag ?? -1,
      method,
      note: note.trim() || null,
    };
    if (Object.keys(next).length === 0) {
      const parsed = intakePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0]);
          if (FIELD_KEYS.includes(key as FieldKey)) {
            next[key as FieldKey] ??= issue.message;
          } else {
            next.form ??= issue.message;
          }
        }
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const valid = payload as IntakePayload;
    if (!duplicateOf) {
      const dup = await findLocalDuplicate(valid);
      if (dup) {
        setDuplicateOf(dup.summary);
        return;
      }
    }

    setSaving(true);
    try {
      const categoryName =
        master?.categories.find((c) => c.id === valid.categoryId)?.name ?? "";
      await enqueueIntake(
        userId,
        valid,
        `${categoryName} · ${formatKg(valid.grossDag - valid.tareDag)} kg`,
      );
      await setMeta(`lastArea:${userId}`, serviceAreaId);
      await setMeta(`lastContainer:${userId}`, containerId);
      toast.success("Tersimpan di perangkat", {
        description: `${categoryName} · ${formatKg(valid.grossDag - valid.tareDag)} kg bersih`,
      });
      resetLoad();
      formRef.current?.querySelector<HTMLInputElement>("#gross")?.focus();
    } catch {
      setErrors({
        form: "Gagal menyimpan di perangkat. Periksa ruang penyimpanan.",
      });
    } finally {
      setSaving(false);
    }
  }

  if (!loaded || (!master && online)) {
    return <IntakeFormSkeleton />;
  }
  if (!master) {
    return (
      <div className="flex items-start gap-3 rounded-md border-3 border-ink bg-secondary p-5 shadow-brutal">
        <WifiOff aria-hidden className="mt-0.5 size-6 shrink-0" />
        <p>
          Data kategori dan wilayah belum tersimpan di perangkat ini. Buka
          halaman ini sekali saat ada sinyal, setelah itu bisa dipakai offline.
        </p>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-6 rounded-md border-3 border-ink bg-card p-5 shadow-brutal md:p-6"
    >
      {facilities.length > 1 && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="facility" className="text-base">
            TPS 3R
          </Label>
          <select
            id="facility"
            className={selectClass}
            value={facilityId}
            onChange={(e) => {
              setFacilityId(e.target.value);
              setServiceAreaId("");
            }}
          >
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <CategoryPicker
        categories={master.categories}
        value={categoryId}
        onChange={(id) => {
          setCategoryId(id);
          setDuplicateOf(null);
        }}
        error={errors.categoryId}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="area" className="text-base">
            Wilayah asal
          </Label>
          <select
            id="area"
            className={selectClass}
            value={serviceAreaId}
            onChange={(e) => {
              setServiceAreaId(e.target.value);
              setDuplicateOf(null);
            }}
            aria-invalid={Boolean(errors.serviceAreaId) || undefined}
          >
            <option value="">— pilih wilayah —</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          {errors.serviceAreaId && (
            <p className="text-sm font-medium text-destructive-text">
              {errors.serviceAreaId}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="container" className="text-base">
            Wadah
          </Label>
          <select
            id="container"
            className={selectClass}
            value={containerId}
            onChange={(e) => chooseContainer(e.target.value)}
          >
            <option value="">— tanpa preset —</option>
            {master.containers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({formatKg(c.tareDag)} kg)
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <WeightInput
          id="gross"
          label="Berat kotor"
          value={gross}
          onChange={(v) => {
            setGross(v);
            setDuplicateOf(null);
          }}
          error={errors.grossDag}
        />
        <WeightInput
          id="tare"
          label="Tara (berat wadah)"
          value={tare}
          onChange={(v) => {
            setTare(v);
            setDuplicateOf(null);
          }}
          error={errors.tareDag}
          hint="Terisi otomatis dari wadah; boleh diubah."
        />
      </div>

      <output
        aria-live="polite"
        className="flex items-baseline justify-between gap-4 rounded-md border-3 border-ink bg-primary px-5 py-4"
      >
        <span className="font-heading text-lg font-bold">Berat bersih</span>
        <span className="font-mono text-4xl font-bold md:text-5xl">
          {net !== null ? formatKg(net) : "—"}
          <span className="ml-2 text-xl">kg</span>
        </span>
      </output>

      <MethodToggle value={method} onChange={setMethod} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="note" className="text-base">
          Catatan{" "}
          <span className="font-normal text-muted-foreground">(opsional)</span>
        </Label>
        <textarea
          id="note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={2}
          className="rounded-md border-2 border-ink bg-white px-3 py-2 text-base outline-none focus-visible:shadow-brutal-sm"
        />
      </div>

      {duplicateOf && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-md border-2 border-ink bg-secondary p-4"
        >
          <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p className="text-sm">
            <strong>Mirip catatan sebelumnya</strong> ({duplicateOf}) dalam 10
            menit terakhir. Jika ini muatan berbeda, tekan simpan sekali lagi.
          </p>
        </div>
      )}
      {errors.form && (
        <p
          role="alert"
          className="rounded-md border-2 border-ink bg-destructive/15 p-3 text-sm font-medium text-destructive-text"
        >
          {errors.form}
        </p>
      )}

      <Button type="submit" size="lg" disabled={saving}>
        <Save aria-hidden />
        {saving ? "Menyimpan…" : duplicateOf ? "Tetap simpan" : "Simpan"}
      </Button>
    </form>
  );
}

export function IntakeFormSkeleton() {
  return (
    <output
      aria-live="polite"
      className="block rounded-md border-3 border-ink/15 bg-card p-5 md:p-6"
    >
      <span className="sr-only">Memuat formulir…</span>
      <Skeleton className="h-5 w-36" />
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
      <Skeleton className="mt-6 h-20" />
      <Skeleton className="mt-6 h-14" />
    </output>
  );
}

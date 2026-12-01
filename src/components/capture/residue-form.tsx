"use client";

import { cn } from "cn";
import { AlertTriangle, Check, Save, Truck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { v7 as uuidv7 } from "uuid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import type { MeasureMethod } from "@/lib/intake";
import {
  PARTNER_TYPE_LABEL,
  type PartnerType,
  RESIDUE_DESTINATION_TYPES,
} from "@/lib/partners";
import { type ResiduePayload, residuePayloadSchema } from "@/lib/residue";
import { formatKg, parseKg } from "@/lib/weight";
import { getMeta, localDb, setMeta } from "@/offline/db";
import { enqueueRecord, requestSync } from "@/offline/sync-engine";
import { toastSaved } from "./form-parts";
import { PhotoField, queuePickedPhoto } from "./photo-field";
import { MethodToggle } from "./pickers";
import { MasterMissing, useMasterData } from "./use-master-data";
import { WeightInput } from "./weight-input";

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

const FIELD_KEYS = ["partnerId", "weightDag", "staffName", "vehicle"] as const;
type FieldKey = (typeof FIELD_KEYS)[number];
type Errors = Partial<Record<FieldKey | "form", string>>;

const metaKey = (name: string, userId: string) => `residue.${name}:${userId}`;

/**
 * Residu ke TPA (PRD FK05). Works offline like the intake form. Stock leaves the
 * facility once, when this is saved; the destination's confirmation comes later.
 */
export function ResidueForm({
  userId,
  facilities,
}: {
  userId: string;
  facilities: { id: string; name: string }[];
}) {
  const state = useMasterData(userId);
  const master = state.status === "ready" ? state.master : undefined;

  const [facilityId, setFacilityId] = useState(facilities[0]?.id ?? "");
  const [partnerId, setPartnerId] = useState("");
  const [weight, setWeight] = useState("");
  const [method, setMethod] = useState<MeasureMethod>("ditimbang");
  const [staffName, setStaffName] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [duplicateOf, setDuplicateOf] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const destinations = useMemo(
    () =>
      master?.partners.filter(
        (p) =>
          p.facilityId === facilityId &&
          RESIDUE_DESTINATION_TYPES.includes(p.type as PartnerType),
      ) ?? [],
    [master, facilityId],
  );

  // Defaults: last destination / crew / vehicle used on this device, else the
  // first TPA (TPA Jatibarang in the pilot).
  useEffect(() => {
    if (destinations.length === 0) return;
    void (async () => {
      const [lastPartner, lastStaff, lastVehicle] = await Promise.all([
        getMeta<string>(metaKey("partner", userId)),
        getMeta<string>(metaKey("staff", userId)),
        getMeta<string>(metaKey("vehicle", userId)),
      ]);
      setPartnerId((current) => {
        if (current && destinations.some((d) => d.id === current))
          return current;
        if (lastPartner && destinations.some((d) => d.id === lastPartner))
          return lastPartner;
        return (
          destinations.find((d) => d.type === "tpa")?.id ?? destinations[0].id
        );
      });
      setStaffName((v) => v || lastStaff || "");
      setVehicle((v) => v || lastVehicle || "");
    })();
  }, [destinations, userId]);

  const weightDag = parseKg(weight);

  function clearWarning() {
    setDuplicateOf(null);
  }

  async function findLocalDuplicate(payload: ResiduePayload) {
    const since = Date.now() - DUPLICATE_WINDOW_MS;
    const recent = await localDb.outbox
      .where("userId")
      .equals(userId)
      .filter(
        (item) =>
          item.entity === "residue_shipment" &&
          new Date(item.createdAt).getTime() >= since,
      )
      .toArray();
    return recent.find((item) => {
      const p = item.payload as ResiduePayload;
      return (
        p.partnerId === payload.partnerId && p.weightDag === payload.weightDag
      );
    });
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;

    const next: Errors = {};
    if (!partnerId) next.partnerId = "Pilih tujuan residu.";
    if (weight.trim() === "") next.weightDag = "Isi berat residu.";
    else if (weightDag === null)
      next.weightDag = "Angka kg, maksimal 2 desimal.";

    const payload = {
      id: uuidv7(),
      facilityId,
      occurredAt: new Date().toISOString(),
      partnerId,
      weightDag: weightDag ?? -1,
      method,
      staffName: staffName.trim(),
      vehicle: vehicle.trim() || null,
      note: note.trim() || null,
    };
    // Schema errors fill fields not already flagged above (friendlier messages win).
    const parsed = residuePayloadSchema.safeParse(payload);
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
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const valid = payload as ResiduePayload;
    if (!duplicateOf) {
      const dup = await findLocalDuplicate(valid);
      if (dup) {
        setDuplicateOf(dup.summary);
        return;
      }
    }

    setSaving(true);
    try {
      const destination =
        destinations.find((d) => d.id === valid.partnerId)?.name ?? "";
      const summary = `${formatKg(valid.weightDag)} kg → ${destination}`;
      const saved = await enqueueRecord(
        userId,
        "residue_shipment",
        valid,
        summary,
      );
      await queuePickedPhoto(userId, "residue_shipment", valid.id, photo);
      requestSync();
      await Promise.all([
        setMeta(metaKey("partner", userId), valid.partnerId),
        setMeta(metaKey("staff", userId), valid.staffName),
        setMeta(metaKey("vehicle", userId), valid.vehicle ?? ""),
      ]);
      toastSaved(saved, "Tersimpan di perangkat", { description: summary });
      setWeight("");
      setNote("");
      setPhoto(null);
      setDuplicateOf(null);
      setErrors({});
      formRef.current?.querySelector<HTMLInputElement>("#weight")?.focus();
    } catch {
      setErrors({
        form: "Gagal menyimpan di perangkat. Periksa ruang penyimpanan.",
      });
    } finally {
      setSaving(false);
    }
  }

  if (state.status === "loading") return <ResidueFormSkeleton />;
  if (!master) return <MasterMissing what="tujuan residu" />;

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
          <NativeSelect
            id="facility"
            value={facilityId}
            onChange={(e) => {
              setFacilityId(e.target.value);
              setPartnerId("");
            }}
          >
            {facilities.map((f) => (
              <NativeSelectOption key={f.id} value={f.id}>
                {f.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-base font-medium">Tujuan</legend>
        {destinations.length === 0 ? (
          <p className="rounded-md border-2 border-dashed border-ink/40 p-4 text-sm text-muted-foreground">
            Belum ada tujuan (TPA/pengangkut) untuk TPS 3R ini. Minta penanggung
            jawab menambahkannya di Data master → Mitra.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {destinations.map((d) => {
              const selected = d.id === partnerId;
              return (
                <label
                  key={d.id}
                  data-testid="destination-option"
                  className={cn(
                    "relative flex min-h-16 cursor-pointer items-center gap-3 rounded-md border-2 border-ink p-3 transition-transform duration-100 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring motion-reduce:transition-none",
                    selected
                      ? "translate-x-[3px] translate-y-[3px] bg-cat-residu shadow-none ring-3 ring-ink ring-offset-2"
                      : "bg-white shadow-brutal hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-brutal-sm",
                  )}
                >
                  <input
                    type="radio"
                    name="partner"
                    value={d.id}
                    checked={selected}
                    onChange={() => {
                      setPartnerId(d.id);
                      clearWarning();
                    }}
                    className="sr-only"
                  />
                  <Truck aria-hidden className="size-6 shrink-0" />
                  <span className="flex flex-col">
                    <span className="font-heading leading-tight font-bold">
                      {d.name}
                    </span>
                    <span className="font-mono text-xs">
                      {PARTNER_TYPE_LABEL[d.type as PartnerType] ?? d.type}
                    </span>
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
        {errors.partnerId && (
          <p className="text-sm font-medium text-destructive-text">
            {errors.partnerId}
          </p>
        )}
      </fieldset>

      <WeightInput
        id="weight"
        label="Berat residu"
        value={weight}
        onChange={(v) => {
          setWeight(v);
          clearWarning();
        }}
        error={errors.weightDag}
        hint="Berat yang diangkut keluar dari TPS 3R."
      />

      <MethodToggle value={method} onChange={setMethod} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="staff" className="text-base">
            Petugas pengangkut
          </Label>
          <Input
            id="staff"
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            maxLength={80}
            autoComplete="off"
            aria-invalid={Boolean(errors.staffName) || undefined}
          />
          {errors.staffName && (
            <p className="text-sm font-medium text-destructive-text">
              {errors.staffName}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="vehicle" className="text-base">
            Kendaraan / plat{" "}
            <span className="font-normal text-muted-foreground">
              (opsional)
            </span>
          </Label>
          <Input
            id="vehicle"
            value={vehicle}
            onChange={(e) => setVehicle(e.target.value.toUpperCase())}
            maxLength={40}
            autoComplete="off"
            placeholder="H 1234 AB"
            aria-invalid={Boolean(errors.vehicle) || undefined}
          />
          {errors.vehicle && (
            <p className="text-sm font-medium text-destructive-text">
              {errors.vehicle}
            </p>
          )}
        </div>
      </div>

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

      <PhotoField label="Foto bukti residu" file={photo} onChange={setPhoto} />

      {duplicateOf && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-md border-2 border-ink bg-secondary p-4"
        >
          <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p className="text-sm">
            <strong>Mirip catatan sebelumnya</strong> ({duplicateOf}) dalam 10
            menit terakhir. Jika ini angkutan berbeda, tekan simpan sekali lagi.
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

      <Button
        type="submit"
        size="lg"
        disabled={saving || destinations.length === 0}
      >
        <Save aria-hidden />
        {saving ? "Menyimpan…" : duplicateOf ? "Tetap simpan" : "Simpan"}
      </Button>
    </form>
  );
}

export function ResidueFormSkeleton() {
  return (
    <output
      aria-live="polite"
      className="block rounded-md border-3 border-ink/15 bg-card p-5 md:p-6"
    >
      <span className="sr-only">Memuat formulir…</span>
      <Skeleton className="h-5 w-20" />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
      <Skeleton className="mt-6 h-5 w-28" />
      <Skeleton className="mt-2 h-16" />
      <Skeleton className="mt-6 h-12" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
      <Skeleton className="mt-6 h-14" />
    </output>
  );
}

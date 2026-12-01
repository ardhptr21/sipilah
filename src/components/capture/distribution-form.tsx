"use client";

import { Handshake, Package } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { v7 as uuidv7 } from "uuid";
import {
  type DistributionPayload,
  distributionPayloadSchema,
} from "@/lib/distribution";
import type { MeasureMethod } from "@/lib/intake";
import {
  PARTNER_TYPE_LABEL,
  type PartnerType,
  PRODUCT_RECIPIENT_TYPES,
} from "@/lib/partners";
import { formatKg, parseKg } from "@/lib/weight";
import { getMeta, setMeta } from "@/offline/db";
import { enqueueRecord, requestSync } from "@/offline/sync-engine";
import {
  CaptureFormSkeleton,
  collectIssues,
  DuplicateWarning,
  FacilitySelect,
  FormCard,
  FormError,
  NoteField,
  OptionTiles,
  recentOutbox,
  SaveButton,
  toastSaved,
} from "./form-parts";
import { PhotoField, queuePickedPhoto } from "./photo-field";
import { MethodToggle } from "./pickers";
import { MasterMissing, useMasterData } from "./use-master-data";
import { WeightInput } from "./weight-input";

const FIELDS = ["productTypeId", "partnerId", "weightDag"] as const;
type Errors = Partial<Record<(typeof FIELDS)[number] | "form", string>>;

/**
 * Penyaluran produk (PRD FK04). Offline-first. Product stock leaves once, when
 * saved; the recipient's confirmation is recorded later under Konfirmasi.
 */
export function DistributionForm({
  userId,
  facilities,
}: {
  userId: string;
  facilities: { id: string; name: string }[];
}) {
  const state = useMasterData(userId);
  const master = state.status === "ready" ? state.master : undefined;

  const [facilityId, setFacilityId] = useState(facilities[0]?.id ?? "");
  const [productTypeId, setProductTypeId] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [weight, setWeight] = useState("");
  const [method, setMethod] = useState<MeasureMethod>("ditimbang");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [duplicateOf, setDuplicateOf] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const recipients = useMemo(
    () =>
      master?.partners.filter(
        (p) =>
          p.facilityId === facilityId &&
          PRODUCT_RECIPIENT_TYPES.includes(p.type as PartnerType),
      ) ?? [],
    [master, facilityId],
  );

  // Default recipient: the last one used on this device.
  useEffect(() => {
    if (recipients.length === 0) return;
    void getMeta<string>(`distribution.partner:${userId}`).then((last) => {
      setPartnerId((current) =>
        current && recipients.some((r) => r.id === current)
          ? current
          : last && recipients.some((r) => r.id === last)
            ? last
            : "",
      );
    });
  }, [recipients, userId]);

  const weightDag = parseKg(weight);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;

    const next: Errors = {};
    if (weight.trim() !== "" && weightDag === null) {
      next.weightDag = "Angka kg, maksimal 2 desimal.";
    }
    const payload = {
      id: uuidv7(),
      facilityId,
      occurredAt: new Date().toISOString(),
      productTypeId,
      partnerId,
      weightDag: weight.trim() === "" ? Number.NaN : (weightDag ?? -1),
      method,
      note: note.trim() || null,
    };
    const parsed = distributionPayloadSchema.safeParse(payload);
    if (!parsed.success) collectIssues(parsed.error.issues, FIELDS, next);
    setErrors(next);
    if (Object.keys(next).length > 0 || !parsed.success) return;
    const valid: DistributionPayload = parsed.data;

    if (!duplicateOf) {
      const dup = (await recentOutbox(userId, "distribution")).find((item) => {
        const p = item.payload as DistributionPayload;
        return (
          p.partnerId === valid.partnerId &&
          p.productTypeId === valid.productTypeId &&
          p.weightDag === valid.weightDag
        );
      });
      if (dup) {
        setDuplicateOf(dup.summary);
        return;
      }
    }

    setSaving(true);
    try {
      const product =
        master?.productTypes.find((p) => p.id === valid.productTypeId)?.name ??
        "";
      const recipient =
        recipients.find((r) => r.id === valid.partnerId)?.name ?? "";
      const summary = `${product} ${formatKg(valid.weightDag)} kg → ${recipient}`;
      const saved = await enqueueRecord(userId, "distribution", valid, summary);
      await queuePickedPhoto(userId, "distribution", valid.id, photo);
      requestSync();
      await setMeta(`distribution.partner:${userId}`, valid.partnerId);
      toastSaved(saved, "Tersimpan di perangkat", { description: summary });
      setWeight("");
      setNote("");
      setPhoto(null);
      setProductTypeId("");
      setDuplicateOf(null);
      setErrors({});
    } catch {
      setErrors({
        form: "Gagal menyimpan di perangkat. Periksa ruang penyimpanan.",
      });
    } finally {
      setSaving(false);
    }
  }

  if (state.status === "loading") return <DistributionFormSkeleton />;
  if (!master) return <MasterMissing what="produk dan penerima" />;

  const resetWarning = () => setDuplicateOf(null);

  return (
    <FormCard formRef={formRef} onSubmit={onSubmit}>
      <FacilitySelect
        facilities={facilities}
        value={facilityId}
        onChange={(id) => {
          setFacilityId(id);
          setPartnerId("");
        }}
      />

      <OptionTiles
        legend="Produk"
        name="product"
        testId="product-option"
        icon={Package}
        options={master.productTypes.map((p) => ({ id: p.id, label: p.name }))}
        value={productTypeId}
        onChange={(id) => {
          setProductTypeId(id);
          resetWarning();
        }}
        error={errors.productTypeId}
        empty="Belum ada jenis produk. Minta penanggung jawab menambahkannya di Data master → Produk."
      />

      <OptionTiles
        legend="Penerima"
        name="partner"
        testId="recipient-option"
        icon={Handshake}
        selectedClass="bg-accent"
        options={recipients.map((r) => ({
          id: r.id,
          label: r.name,
          sub: PARTNER_TYPE_LABEL[r.type as PartnerType],
        }))}
        value={partnerId}
        onChange={(id) => {
          setPartnerId(id);
          resetWarning();
        }}
        error={errors.partnerId}
        empty="Belum ada pengepul atau bank sampah. Minta penanggung jawab menambahkannya di Data master → Mitra."
      />

      <WeightInput
        id="weight"
        label="Berat disalurkan"
        value={weight}
        onChange={(v) => {
          setWeight(v);
          resetWarning();
        }}
        error={errors.weightDag}
        hint="Boleh sebagian dari stok produk."
      />

      <MethodToggle value={method} onChange={setMethod} />
      <NoteField value={note} onChange={setNote} />

      <PhotoField
        label="Foto bukti serah terima"
        file={photo}
        onChange={setPhoto}
      />
      <p className="text-sm text-muted-foreground">
        Penyaluran tidak dihitung &ldquo;terdaur ulang&rdquo; hanya karena sudah
        diserahkan.
      </p>

      <DuplicateWarning summary={duplicateOf} />
      <FormError error={errors.form} />
      <SaveButton
        saving={saving}
        duplicate={Boolean(duplicateOf)}
        disabled={recipients.length === 0}
      />
    </FormCard>
  );
}

export function DistributionFormSkeleton() {
  return <CaptureFormSkeleton blocks={4} />;
}

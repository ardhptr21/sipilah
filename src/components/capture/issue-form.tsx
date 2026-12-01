"use client";

import { cn } from "cn";
import {
  CircleHelp,
  Cog,
  Scale,
  Shuffle,
  Truck,
  UserX,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { v7 as uuidv7 } from "uuid";
import { Label } from "@/components/ui/label";
import {
  ISSUE_TYPE_LABEL,
  ISSUE_TYPES,
  type IssuePayload,
  type IssueType,
  issuePayloadSchema,
  SEVERITIES,
  SEVERITY_LABEL,
  type Severity,
} from "@/lib/issues";
import { enqueueRecord, requestSync } from "@/offline/sync-engine";
import {
  collectIssues,
  FacilitySelect,
  FieldError,
  FormCard,
  FormError,
  OptionTiles,
  SaveButton,
  toastSaved,
} from "./form-parts";
import { PhotoField, queuePickedPhoto } from "./photo-field";

const ICONS: Record<IssueType, typeof Cog> = {
  mesin_rusak: Cog,
  timbangan_bermasalah: Scale,
  petugas_kurang: UserX,
  sampah_tidak_terpilah: Shuffle,
  listrik_padam: Zap,
  armada_terlambat: Truck,
  lainnya: CircleHelp,
};

const SEVERITY_CLASS: Record<Severity, string> = {
  rendah: "bg-primary",
  sedang: "bg-secondary",
  tinggi: "bg-destructive",
};

const FIELDS = ["type", "severity", "impact"] as const;
type Errors = Partial<Record<(typeof FIELDS)[number] | "form", string>>;

/** Lapor kendala (PRD FK07). Works offline; the PJ follows up on the board. */
export function IssueForm({
  userId,
  facilities,
}: {
  userId: string;
  facilities: { id: string; name: string }[];
}) {
  const [facilityId, setFacilityId] = useState(facilities[0]?.id ?? "");
  const [type, setType] = useState("");
  const [severity, setSeverity] = useState<Severity | "">("");
  const [impact, setImpact] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    const parsed = issuePayloadSchema.safeParse({
      id: uuidv7(),
      facilityId,
      occurredAt: new Date().toISOString(),
      type,
      severity,
      impact,
    });
    if (!parsed.success) {
      setErrors(collectIssues(parsed.error.issues, FIELDS, {}));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const valid: IssuePayload = parsed.data;
      const summary = `${ISSUE_TYPE_LABEL[valid.type]} · ${SEVERITY_LABEL[valid.severity].toLowerCase()}`;
      const saved = await enqueueRecord(userId, "issue", valid, summary);
      await queuePickedPhoto(userId, "issue", valid.id, photo);
      requestSync();
      toastSaved(saved, "Kendala tersimpan di perangkat", {
        description: summary,
      });
      setType("");
      setSeverity("");
      setImpact("");
      setPhoto(null);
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
      <OptionTiles
        legend="Jenis kendala"
        name="type"
        testId="issue-type-option"
        options={ISSUE_TYPES.map((t) => ({
          id: t,
          label: ISSUE_TYPE_LABEL[t],
          icon: ICONS[t],
        }))}
        value={type}
        onChange={setType}
        error={errors.type}
        empty=""
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-base font-medium">Tingkat dampak</legend>
        <div className="grid grid-cols-3 overflow-hidden rounded-md border-2 border-ink">
          {SEVERITIES.map((s, i) => (
            <label
              key={s}
              className={cn(
                "grid h-12 cursor-pointer place-items-center font-heading font-bold has-[:focus-visible]:outline-3 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-ring",
                i > 0 && "border-l-2 border-ink",
                severity === s ? SEVERITY_CLASS[s] : "bg-white hover:bg-muted",
              )}
            >
              <input
                type="radio"
                name="severity"
                value={s}
                checked={severity === s}
                onChange={() => setSeverity(s)}
                className="sr-only"
              />
              {SEVERITY_LABEL[s]}
            </label>
          ))}
        </div>
        <FieldError error={errors.severity} />
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor="impact" className="text-base">
          Apa dampaknya?
        </Label>
        <textarea
          id="impact"
          value={impact}
          onChange={(e) => setImpact(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="mis. Mesin pencacah mati, plastik menumpuk ±200 kg."
          aria-invalid={Boolean(errors.impact) || undefined}
          className="rounded-md border-2 border-ink bg-white px-3 py-2 text-base outline-none focus-visible:shadow-brutal-sm aria-invalid:bg-destructive/15"
        />
        <FieldError error={errors.impact} />
      </div>
      <PhotoField label="Foto kendala" file={photo} onChange={setPhoto} />
      <FormError error={errors.form} />
      <SaveButton saving={saving} label="Laporkan kendala" />
    </FormCard>
  );
}

export { ICONS as ISSUE_ICONS };

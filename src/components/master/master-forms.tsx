"use client";

import { Plus, Power } from "lucide-react";
import { useActionState, useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  addAreaAction,
  addCategoryAction,
  addClosureAction,
  addContainerAction,
  addPartnerAction,
  addProcessTypeAction,
  addProductTypeAction,
  addScheduleAction,
  deleteMasterAction,
  type MasterActionState,
  type MasterKind,
  toggleActiveAction,
} from "@/app/app/master/actions";
import { DeleteButton } from "@/components/delete-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { PARTNER_TYPE_LABEL, PARTNER_TYPES } from "@/lib/partners";
import { WEEKDAY_LABEL } from "@/lib/schedule";

function useToast(state: MasterActionState, onSuccess?: () => void) {
  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      toast.success(state.message);
      onSuccess?.();
    } else {
      toast.error(state.message);
    }
  }, [state, onSuccess]);
}

function useResettingAction(
  action: (s: MasterActionState, f: FormData) => Promise<MasterActionState>,
) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(action, null);
  const reset = useCallback(() => ref.current?.reset(), []);
  useToast(state, reset);
  return { ref, formAction, pending };
}

function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      {children}
    </div>
  );
}

function AddButton({ pending }: { pending: boolean }) {
  return (
    <Button type="submit" variant="secondary" disabled={pending}>
      <Plus aria-hidden /> Tambah
    </Button>
  );
}

export function AddCategoryForm() {
  const { ref, formAction, pending } = useResettingAction(addCategoryAction);
  return (
    <form ref={ref} action={formAction} className="mt-4 grid gap-3">
      <div className="grid grid-cols-[6rem_1fr] gap-3">
        <Field id="cat-code" label="Kode">
          <Input id="cat-code" name="code" required maxLength={8} />
        </Field>
        <Field id="cat-name" label="Nama">
          <Input id="cat-name" name="name" required />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field id="cat-group" label="Kelompok">
          <NativeSelect id="cat-group" name="group">
            <NativeSelectOption value="organik">Organik</NativeSelectOption>
            <NativeSelectOption value="anorganik">Anorganik</NativeSelectOption>
            <NativeSelectOption value="residu">Residu</NativeSelectOption>
            <NativeSelectOption value="b3">B3</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field id="cat-color" label="Warna">
          <NativeSelect id="cat-color" name="colorToken">
            <NativeSelectOption value="cat-organik">
              Hijau (organik)
            </NativeSelectOption>
            <NativeSelectOption value="cat-plastik">
              Biru (plastik)
            </NativeSelectOption>
            <NativeSelectOption value="cat-kertas">
              Kuning (kertas)
            </NativeSelectOption>
            <NativeSelectOption value="cat-logam">
              Abu (logam)
            </NativeSelectOption>
            <NativeSelectOption value="cat-kaca">
              Toska (kaca)
            </NativeSelectOption>
            <NativeSelectOption value="cat-residu">
              Merah (residu)
            </NativeSelectOption>
            <NativeSelectOption value="cat-b3">Oranye (B3)</NativeSelectOption>
          </NativeSelect>
        </Field>
      </div>
      <AddButton pending={pending} />
    </form>
  );
}

export function AddContainerForm() {
  const { ref, formAction, pending } = useResettingAction(addContainerAction);
  return (
    <form ref={ref} action={formAction} className="mt-4 grid gap-3">
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <Field id="ctr-name" label="Nama wadah">
          <Input id="ctr-name" name="name" required />
        </Field>
        <Field id="ctr-tare" label="Tara (kg)">
          <Input
            id="ctr-tare"
            name="tareKg"
            inputMode="decimal"
            required
            placeholder="0,40"
          />
        </Field>
      </div>
      <AddButton pending={pending} />
    </form>
  );
}

export function AddAreaForm({
  facilities,
}: {
  facilities: { id: string; name: string; code: string }[];
}) {
  const { ref, formAction, pending } = useResettingAction(addAreaAction);
  return (
    <form ref={ref} action={formAction} className="mt-4 grid gap-3">
      <Field id="area-facility" label="TPS 3R">
        <NativeSelect
          id="area-facility"
          name="facilityId"
          defaultValue={facilities[0]?.id}
        >
          {facilities.map((f) => (
            <NativeSelectOption key={f.id} value={f.id}>
              {f.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field id="area-name" label="Nama wilayah (RT/RW, kelurahan)">
        <Input id="area-name" name="name" required placeholder="RW 06" />
      </Field>
      <AddButton pending={pending} />
    </form>
  );
}

/** Single "name" field, for product and process types. */
export function AddNamedForm({
  kind,
  placeholder,
}: {
  kind: "product" | "process";
  placeholder: string;
}) {
  const { ref, formAction, pending } = useResettingAction(
    kind === "product" ? addProductTypeAction : addProcessTypeAction,
  );
  const id = `${kind}-name`;
  return (
    <form ref={ref} action={formAction} className="mt-4 grid gap-3">
      <Field id={id} label="Nama">
        <Input id={id} name="name" required placeholder={placeholder} />
      </Field>
      <AddButton pending={pending} />
    </form>
  );
}

export function AddPartnerForm({
  facilities,
}: {
  facilities: { id: string; name: string; code: string }[];
}) {
  const { ref, formAction, pending } = useResettingAction(addPartnerAction);
  return (
    <form ref={ref} action={formAction} className="mt-4 grid gap-3">
      {facilities.length > 1 && (
        <Field id="partner-facility" label="TPS 3R">
          <NativeSelect
            id="partner-facility"
            name="facilityId"
            defaultValue={facilities[0]?.id}
          >
            {facilities.map((f) => (
              <NativeSelectOption key={f.id} value={f.id}>
                {f.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {facilities.length === 1 && (
        <input type="hidden" name="facilityId" value={facilities[0].id} />
      )}
      <Field id="partner-name" label="Nama mitra">
        <Input
          id="partner-name"
          name="name"
          required
          placeholder="Bank Sampah RW 03"
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="partner-type" label="Jenis">
          <NativeSelect id="partner-type" name="type">
            {PARTNER_TYPES.map((t) => (
              <NativeSelectOption key={t} value={t}>
                {PARTNER_TYPE_LABEL[t]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field id="partner-contact" label="Kontak (opsional)">
          <Input id="partner-contact" name="contact" placeholder="08…" />
        </Field>
      </div>
      <AddButton pending={pending} />
    </form>
  );
}

/** One weekly service slot for an area (shown on the public /jadwal). */
export function AddScheduleForm({
  areas,
}: {
  areas: { id: string; name: string; facilityName: string }[];
}) {
  const { ref, formAction, pending } = useResettingAction(addScheduleAction);
  const multi = new Set(areas.map((a) => a.facilityName)).size > 1;
  return (
    <form ref={ref} action={formAction} className="mt-4 grid gap-3">
      <Field id="sch-area" label="Wilayah">
        <NativeSelect id="sch-area" name="serviceAreaId">
          {areas.map((a) => (
            <NativeSelectOption key={a.id} value={a.id}>
              {multi ? `${a.facilityName} · ${a.name}` : a.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field id="sch-day" label="Hari">
        <NativeSelect id="sch-day" name="weekday">
          {Object.entries(WEEKDAY_LABEL).map(([value, label]) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="sch-start" label="Mulai">
          <Input
            id="sch-start"
            name="startTime"
            type="time"
            required
            defaultValue="07:00"
          />
        </Field>
        <Field id="sch-end" label="Selesai">
          <Input
            id="sch-end"
            name="endTime"
            type="time"
            required
            defaultValue="09:00"
          />
        </Field>
      </div>
      <Field id="sch-note" label="Catatan (opsional)">
        <Input id="sch-note" name="note" placeholder="mis. khusus organik" />
      </Field>
      <AddButton pending={pending} />
    </form>
  );
}

/** A day the facility is closed; excluded from operating days (§7.2). */
export function AddClosureForm({
  facilities,
}: {
  facilities: { id: string; name: string; code: string }[];
}) {
  const { ref, formAction, pending } = useResettingAction(addClosureAction);
  return (
    <form ref={ref} action={formAction} className="mt-4 grid gap-3">
      {facilities.length > 1 ? (
        <Field id="closure-facility" label="TPS 3R">
          <NativeSelect
            id="closure-facility"
            name="facilityId"
            defaultValue={facilities[0]?.id}
          >
            {facilities.map((f) => (
              <NativeSelectOption key={f.id} value={f.id}>
                {f.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      ) : (
        <input type="hidden" name="facilityId" value={facilities[0]?.id} />
      )}
      <Field id="closure-date" label="Tanggal">
        <Input id="closure-date" name="date" type="date" required />
      </Field>
      <Field id="closure-reason" label="Alasan">
        <Input
          id="closure-reason"
          name="reason"
          required
          placeholder="Libur nasional"
        />
      </Field>
      <AddButton pending={pending} />
    </form>
  );
}

export function MasterItem({
  kind,
  id,
  active,
  title,
  meta,
  swatch,
}: {
  kind: MasterKind;
  id: string;
  active: boolean;
  title: string;
  /** Second line (code, contact, time…); omitted when there is nothing to add. */
  meta?: string;
  swatch?: string;
}) {
  const [state, formAction, pending] = useActionState(toggleActiveAction, null);
  useToast(state);
  return (
    <li
      className={`reveal-group flex items-center gap-3 rounded-md border-2 border-ink p-2 ${active ? "bg-white" : "bg-muted"}`}
    >
      {swatch && (
        <span
          aria-hidden
          className={`size-6 shrink-0 rounded-sm border-2 border-ink ${swatch}`}
        />
      )}
      <div className="min-w-0 flex-1">
        <p
          className={`truncate-reveal font-bold ${active ? "" : "line-through"}`}
        >
          {title}
        </p>
        {(meta || !active) && (
          <p className="truncate-reveal font-mono text-xs text-muted-foreground">
            {[meta, active ? null : "nonaktif"].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>
      <form action={formAction}>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="active" value={active ? "false" : "true"} />
        <Button
          type="submit"
          size="icon-sm"
          variant={active ? "neutral" : "default"}
          disabled={pending}
          aria-label={active ? `Nonaktifkan ${title}` : `Aktifkan ${title}`}
          title={active ? "Nonaktifkan" : "Aktifkan"}
        >
          <Power aria-hidden />
        </Button>
      </form>
      <DeleteButton
        action={deleteMasterAction}
        fields={{ kind, id }}
        itemName={title}
      />
    </li>
  );
}

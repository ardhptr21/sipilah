"use client";

import { Pencil, Plus, Power } from "lucide-react";
import { useActionState, useCallback, useRef } from "react";
import {
  createFacilityAction,
  deleteFacilityAction,
  setFacilityActiveAction,
  updateFacilityAction,
} from "@/app/app/admin/fasilitas/actions";
import { DeleteButton } from "@/components/delete-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useActionToast } from "./use-action-toast";

export type FacilityRow = {
  id: string;
  code: string;
  name: string;
  kelurahan: string | null;
  address: string | null;
  active: boolean;
  members: number;
};

function Fields({
  prefix,
  values,
}: {
  prefix: string;
  values?: Partial<FacilityRow>;
}) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${prefix}-code`} className="text-xs">
            Kode
          </Label>
          <Input
            id={`${prefix}-code`}
            name="code"
            required
            autoCapitalize="characters"
            spellCheck={false}
            defaultValue={values?.code}
            placeholder="TPS3R-PILOT"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${prefix}-name`} className="text-xs">
            Nama
          </Label>
          <Input
            id={`${prefix}-name`}
            name="name"
            required
            defaultValue={values?.name}
            placeholder="TPS 3R Sendangmulyo"
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${prefix}-kelurahan`} className="text-xs">
          Kelurahan (opsional)
        </Label>
        <Input
          id={`${prefix}-kelurahan`}
          name="kelurahan"
          defaultValue={values?.kelurahan ?? ""}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${prefix}-address`} className="text-xs">
          Alamat (opsional)
        </Label>
        <Input
          id={`${prefix}-address`}
          name="address"
          defaultValue={values?.address ?? ""}
        />
      </div>
    </>
  );
}

export function CreateFacilityForm() {
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(createFacilityAction, null);
  const reset = useCallback(() => ref.current?.reset(), []);
  useActionToast(state, reset);
  return (
    <form ref={ref} action={action} className="mt-5 flex flex-col gap-3">
      <Fields prefix="new-facility" />
      <Button type="submit" variant="secondary" disabled={pending}>
        <Plus aria-hidden /> Tambah TPS 3R
      </Button>
    </form>
  );
}

export function FacilityCard({ facility }: { facility: FacilityRow }) {
  const [saveState, save, saving] = useActionState(updateFacilityAction, null);
  const [toggleState, toggle, toggling] = useActionState(
    setFacilityActiveAction,
    null,
  );
  useActionToast(saveState);
  useActionToast(toggleState);

  return (
    <article
      data-testid="facility-card"
      className={`rounded-md border-3 border-ink p-5 ${facility.active ? "bg-card shadow-brutal" : "border-dashed bg-muted"}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm">{facility.code}</p>
          <h3 className="text-lg">{facility.name}</h3>
          <p className="text-sm text-muted-foreground">
            {[facility.kelurahan, `${facility.members} anggota aktif`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <span
          className={`rounded-sm border-2 border-ink px-2 py-0.5 text-xs font-bold ${facility.active ? "bg-primary" : "bg-muted"}`}
        >
          {facility.active ? "Aktif" : "Nonaktif"}
        </span>
      </div>

      <details className="mt-4">
        <summary className="inline-flex cursor-pointer items-center gap-1 font-bold underline decoration-2 underline-offset-4">
          <Pencil aria-hidden className="size-4" /> Ubah data
        </summary>
        <form action={save} className="mt-3 flex flex-col gap-3">
          <input type="hidden" name="id" value={facility.id} />
          <Fields prefix={`f-${facility.id}`} values={facility} />
          <Button type="submit" disabled={saving} className="self-start">
            Simpan
          </Button>
        </form>
      </details>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <form action={toggle} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="id" value={facility.id} />
          <input
            type="hidden"
            name="active"
            value={facility.active ? "false" : "true"}
          />
          <Button
            type="submit"
            variant={facility.active ? "outline" : "secondary"}
            size="sm"
            disabled={toggling}
          >
            <Power aria-hidden /> {facility.active ? "Nonaktifkan" : "Aktifkan"}
          </Button>
          {facility.active && facility.members > 0 && (
            <span className="text-xs text-muted-foreground">
              Menonaktifkan menutup akses {facility.members} anggota ke TPS 3R
              ini. Catatan lama tetap tersimpan.
            </span>
          )}
        </form>
        <DeleteButton
          action={deleteFacilityAction}
          fields={{ id: facility.id }}
          itemName={facility.name}
          label="Hapus"
        />
      </div>
    </article>
  );
}

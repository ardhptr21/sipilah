"use client";

import { Check, Handshake, Truck, X } from "lucide-react";
import { useActionState } from "react";
import { toast } from "sonner";
import {
  type ConfirmState,
  confirmDeliveryAction,
} from "@/app/app/konfirmasi/actions";
import { ProofUploadButton } from "@/components/capture/photo-field";
import { useOnline } from "@/components/sync/sync-status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PROOF_STATUS_LABEL, type ProofEntity } from "@/lib/attachments";
import { ProofViewer } from "./photo-dialog";

export type PendingDelivery = {
  kind: "distribution" | "residue";
  id: string;
  title: string;
  weightKg: string;
  partner: string;
  when: string;
  by: string;
  proofStatus: string;
  attachmentIds: string[];
};

/** One record awaiting the recipient's answer: received (with kg) or refused. */
export function ConfirmCard({
  item,
  userId,
}: {
  item: PendingDelivery;
  userId: string;
}) {
  const online = useOnline();
  // Toast from the action itself: on success the page revalidates and this card
  // unmounts, so an effect watching the state would never run.
  const [, action, pending] = useActionState<ConfirmState, FormData>(
    async (prev, formData) => {
      const result = await confirmDeliveryAction(prev, formData);
      if (result?.ok) toast.success(result.message);
      else if (result) toast.error(result.message);
      return result;
    },
    null,
  );

  const Icon = item.kind === "distribution" ? Handshake : Truck;
  const field = (name: string) => `${name}-${item.id}`;

  return (
    <li
      data-testid="pending-delivery"
      className="rounded-md border-3 border-ink bg-card p-4 shadow-brutal-sm"
    >
      <div className="flex items-start gap-3">
        <span
          className={`grid size-10 shrink-0 place-items-center rounded-md border-2 border-ink ${item.kind === "distribution" ? "bg-accent" : "bg-cat-residu"}`}
        >
          <Icon aria-hidden className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-heading font-bold">
            {item.title} · <span className="font-mono">{item.weightKg} kg</span>
          </p>
          <p className="text-sm">→ {item.partner}</p>
          <p className="font-mono text-xs text-muted-foreground">
            {item.when} · oleh {item.by}
          </p>
        </div>
      </div>
      <ProofRow
        userId={userId}
        entity={
          item.kind === "distribution" ? "distribution" : "residue_shipment"
        }
        entityId={item.id}
        title={`${item.title} · ${item.weightKg} kg`}
        proofStatus={item.proofStatus}
        attachmentIds={item.attachmentIds}
      />
      <form action={action} className="mt-4 grid gap-3">
        <input type="hidden" name="kind" value={item.kind} />
        <input type="hidden" name="id" value={item.id} />
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <div className="flex flex-col gap-1">
            <Label htmlFor={field("kg")} className="text-xs">
              Berat diterima (kg)
            </Label>
            <Input
              id={field("kg")}
              name="receivedKg"
              inputMode="decimal"
              placeholder={item.weightKg}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={field("note")} className="text-xs">
              Catatan (wajib bila ditolak)
            </Label>
            <Input id={field("note")} name="note" maxLength={300} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            name="outcome"
            value="diterima"
            disabled={pending || !online}
          >
            <Check aria-hidden /> Diterima
          </Button>
          <Button
            type="submit"
            name="outcome"
            value="ditolak_penerima"
            variant="destructive"
            disabled={pending || !online}
          >
            <X aria-hidden /> Ditolak
          </Button>
          {!online && (
            <span className="self-center text-sm text-muted-foreground">
              Butuh koneksi internet.
            </span>
          )}
        </div>
      </form>
    </li>
  );
}

/** Proof status badge, links to stored photos, or an upload button. */
export function ProofRow({
  userId,
  entity,
  entityId,
  proofStatus,
  attachmentIds,
  title,
}: {
  userId: string;
  title: string;
  entity: ProofEntity;
  entityId: string;
  proofStatus: string;
  attachmentIds: string[];
}) {
  const complete = proofStatus === "lengkap";
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <span
        data-testid="proof-status"
        className={`border-2 border-ink px-2 py-0.5 text-xs font-bold uppercase ${complete ? "bg-primary" : "bg-secondary"}`}
      >
        {PROOF_STATUS_LABEL[proofStatus] ?? proofStatus}
      </span>
      <ProofViewer attachmentIds={attachmentIds} title={title} />
      {!complete && (
        <ProofUploadButton
          userId={userId}
          entity={entity}
          entityId={entityId}
        />
      )}
    </div>
  );
}

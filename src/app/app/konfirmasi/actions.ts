"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseKg } from "@/lib/weight";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { confirmDelivery } from "@/server/delivery";

// Delivery confirmation form (PRD §7.5, FK04, FK05). Rules live in
// @/server/delivery so they can be tested without Next.js.

export type ConfirmState = { ok: boolean; message: string } | null;

const schema = z
  .object({
    kind: z.enum(["distribution", "residue"]),
    id: z.uuid(),
    outcome: z.enum(["diterima", "ditolak_penerima"]),
    receivedKg: z.string().trim().default(""),
    note: z
      .string()
      .trim()
      .max(300, "Catatan maksimal 300 karakter.")
      .default(""),
  })
  .refine((v) => v.outcome !== "ditolak_penerima" || v.note.length >= 3, {
    message: "Tulis alasan penolakan.",
  });

export async function confirmDeliveryAction(
  _prev: ConfirmState,
  formData: FormData,
): Promise<ConfirmState> {
  const user = await requireUser("/app/konfirmasi");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0].message };
  }
  const { kind, id, outcome, note } = parsed.data;

  let receivedWeightDag: number | null = null;
  if (outcome === "diterima" && parsed.data.receivedKg !== "") {
    receivedWeightDag = parseKg(parsed.data.receivedKg);
    if (receivedWeightDag === null) {
      return {
        ok: false,
        message: "Berat diterima: angka kg, maks. 2 desimal.",
      };
    }
  }

  const result = await confirmDelivery({
    db,
    actor: user,
    kind,
    id,
    outcome,
    receivedWeightDag,
    note: note || null,
  });
  if (!result.ok) return result;

  revalidatePath("/app/konfirmasi");
  return result;
}

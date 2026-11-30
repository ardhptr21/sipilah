"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { RECORD_TYPES, VALIDATION_ACTIONS } from "@/lib/records";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { decideCorrection } from "@/server/records/corrections";
import { changeValidation } from "@/server/records/validation";

// PRD FK09. Permission checks live in the server/records functions.

export type ActionResult = { ok: boolean; message: string } | null;

const validationSchema = z.object({
  type: z.enum(RECORD_TYPES),
  action: z.enum(VALIDATION_ACTIONS),
  ids: z.array(z.uuid()).min(1, "Tidak ada catatan dipilih.").max(500),
  reason: z.string().max(300).optional(),
});

export async function changeValidationAction(input: {
  type: string;
  action: string;
  ids: string[];
  reason?: string;
}): Promise<ActionResult> {
  const user = await requireUser("/app/validasi");
  const parsed = validationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0].message };
  }
  const result = await changeValidation({ db, actor: user, ...parsed.data });
  if (!result.ok) return result;
  revalidatePath("/app/validasi");
  const verb = {
    validasi: "divalidasi",
    tolak: "ditolak",
    batalkan: "dibatalkan",
  }[parsed.data.action];
  return {
    ok: true,
    message:
      result.changed === 0
        ? "Tidak ada yang berubah (status sudah berbeda)."
        : `${result.changed} catatan ${verb}.${result.skipped ? ` ${result.skipped} dilewati.` : ""}`,
  };
}

const decisionSchema = z.object({
  requestId: z.uuid(),
  approve: z.boolean(),
  note: z.string().max(300).optional(),
});

export async function decideCorrectionAction(input: {
  requestId: string;
  approve: boolean;
  note?: string;
}): Promise<ActionResult> {
  const user = await requireUser("/app/validasi");
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Data tidak valid." };
  const result = await decideCorrection({ db, actor: user, ...parsed.data });
  revalidatePath("/app/validasi");
  return result;
}

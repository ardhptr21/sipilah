"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CORRECTABLE_TYPES } from "@/lib/records";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { requestCorrection } from "@/server/records/corrections";

// PRD FK09: recorders propose corrections; nothing changes until the PJ decides.

const schema = z.object({
  type: z.enum(CORRECTABLE_TYPES as [string, ...string[]]),
  id: z.uuid(),
  proposed: z.record(z.string(), z.unknown()),
  reason: z.string().max(300),
});

export async function requestCorrectionAction(input: {
  type: string;
  id: string;
  proposed: Record<string, unknown>;
  reason: string;
}): Promise<{ ok: boolean; message: string }> {
  const user = await requireUser("/app/catatan");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Data tidak valid." };
  const result = await requestCorrection({
    db,
    actor: user,
    type: parsed.data.type as (typeof CORRECTABLE_TYPES)[number],
    id: parsed.data.id,
    proposed: parsed.data.proposed,
    reason: parsed.data.reason,
  });
  if (result.ok) revalidatePath("/app/catatan");
  return result;
}

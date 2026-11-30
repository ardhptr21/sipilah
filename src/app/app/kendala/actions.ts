"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ISSUE_STATUSES } from "@/lib/issues";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { transitionIssue } from "@/server/issues";

// PRD FK07: the PJ moves an issue one step forward. Rules live in server/issues.

const schema = z.object({
  issueId: z.uuid(),
  to: z.enum(ISSUE_STATUSES),
  note: z.string().max(500).optional(),
  picUserId: z.string().max(64).optional(),
  resolutionAction: z.string().max(500).optional(),
  resolvedAt: z.iso.datetime({ offset: true }).optional(),
});

export async function transitionIssueAction(
  input: z.input<typeof schema>,
): Promise<{ ok: boolean; message: string }> {
  const user = await requireUser("/app/kendala");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Data tidak valid." };
  const { resolvedAt, ...rest } = parsed.data;
  const result = await transitionIssue({
    db,
    actor: user,
    ...rest,
    resolvedAt: resolvedAt ? new Date(resolvedAt) : null,
  });
  if (result.ok) {
    revalidatePath("/app/kendala");
    revalidatePath(`/app/kendala/${parsed.data.issueId}`);
  }
  return { ok: result.ok, message: result.message };
}

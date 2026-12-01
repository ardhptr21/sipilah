"use server";

import { eq } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { facilitySchema } from "@/lib/facilities";
import { writeAudit } from "@/server/audit";
import { requireAdmin } from "@/server/auth/session";
import { db } from "@/server/db";
import { facility } from "@/server/db/schema";
import { deleteAudited } from "@/server/deletion";

// Facilities (PRD FK12): admin only. Never deleted, only deactivated: records,
// memberships and audit rows keep pointing at them.

export type FacilityActionState = { ok: boolean; message: string } | null;

const PATH = "/app/admin/fasilitas";

const fail = (message: string): FacilityActionState => ({
  ok: false,
  message,
});
function done(message: string): FacilityActionState {
  revalidatePath(PATH);
  // Public pages list active facilities.
  updateTag("hasil");
  updateTag("jadwal");
  return { ok: true, message };
}

function isUniqueViolation(error: unknown) {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

export async function createFacilityAction(
  _prev: FacilityActionState,
  formData: FormData,
): Promise<FacilityActionState> {
  const admin = await requireAdmin();
  const parsed = facilitySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  try {
    const [row] = await db
      .insert(facility)
      .values(parsed.data)
      .returning({ id: facility.id });
    await writeAudit(db, {
      facilityId: row.id,
      entityType: "facility",
      entityId: row.id,
      action: "buat",
      after: parsed.data,
      actorUserId: admin.id,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return fail(`Kode ${parsed.data.code} sudah dipakai.`);
    }
    throw error;
  }
  return done(`${parsed.data.name} ditambahkan.`);
}

const updateSchema = facilitySchema.extend({ id: z.uuid() });

export async function updateFacilityAction(
  _prev: FacilityActionState,
  formData: FormData,
): Promise<FacilityActionState> {
  const admin = await requireAdmin();
  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { id, ...values } = parsed.data;
  const [before] = await db
    .select({
      code: facility.code,
      name: facility.name,
      kelurahan: facility.kelurahan,
      address: facility.address,
    })
    .from(facility)
    .where(eq(facility.id, id))
    .limit(1);
  if (!before) return fail("TPS 3R tidak ditemukan.");
  try {
    await db.transaction(async (tx) => {
      await tx.update(facility).set(values).where(eq(facility.id, id));
      await writeAudit(tx, {
        facilityId: id,
        entityType: "facility",
        entityId: id,
        action: "ubah",
        before,
        after: values,
        actorUserId: admin.id,
      });
    });
  } catch (error) {
    if (isUniqueViolation(error))
      return fail(`Kode ${values.code} sudah dipakai.`);
    throw error;
  }
  return done("Perubahan disimpan.");
}

const toggleSchema = z.object({
  id: z.uuid(),
  active: z.enum(["true", "false"]),
});

export async function setFacilityActiveAction(
  _prev: FacilityActionState,
  formData: FormData,
): Promise<FacilityActionState> {
  const admin = await requireAdmin();
  const parsed = toggleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Data tidak valid.");
  const active = parsed.data.active === "true";
  const { id } = parsed.data;
  const updated = await db.transaction(async (tx) => {
    const rows = await tx
      .update(facility)
      .set({ active })
      .where(eq(facility.id, id))
      .returning({ id: facility.id });
    await writeAudit(
      tx,
      rows.map((r) => ({
        facilityId: r.id,
        entityType: "facility",
        entityId: r.id,
        action: active ? "aktifkan" : "nonaktifkan",
        after: { active },
        actorUserId: admin.id,
      })),
    );
    return rows;
  });
  if (updated.length === 0) return fail("TPS 3R tidak ditemukan.");
  return done(active ? "TPS 3R diaktifkan." : "TPS 3R dinonaktifkan.");
}

const deleteSchema = z.object({ id: z.uuid() });

/**
 * Delete a facility for good. Only while it has no members, records or master
 * data of its own; otherwise deactivate it.
 */
export async function deleteFacilityAction(
  _prev: FacilityActionState,
  formData: FormData,
): Promise<FacilityActionState> {
  const admin = await requireAdmin();
  const parsed = deleteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Data tidak valid.");
  const { id } = parsed.data;
  const result = await deleteAudited(db, {
    entityType: "facility",
    entityId: id,
    actorUserId: admin.id,
    facilityId: id,
    remove: async (tx) =>
      (await tx.delete(facility).where(eq(facility.id, id)).returning())[0],
  });
  if (!result.ok) {
    return fail(
      result.reason === "in_use"
        ? "Tidak bisa dihapus: TPS 3R ini masih punya anggota, catatan, atau data master. Nonaktifkan saja."
        : "TPS 3R tidak ditemukan.",
    );
  }
  return done("TPS 3R dihapus.");
}

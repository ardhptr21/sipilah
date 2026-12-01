"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { FACILITY_ROLES } from "@/lib/roles";
import { auth } from "@/server/auth";
import { placeholderEmail, USERNAME_PATTERN } from "@/server/auth/config";
import { requireAdmin } from "@/server/auth/session";
import { db } from "@/server/db";
import { facility, membership, user } from "@/server/db/schema";
import { deleteAudited } from "@/server/deletion";

// Every action re-checks admin rights itself (never trust that the page did).
// Better Auth's admin endpoints also verify the caller's session via headers.

export type ActionState = { ok: boolean; message: string } | null;

const PATH = "/app/admin/pengguna";

const fail = (message: string): ActionState => ({ ok: false, message });
const done = (message: string): ActionState => {
  revalidatePath(PATH);
  return { ok: true, message };
};

const password = z
  .string()
  .min(8, "Kata sandi minimal 8 karakter.")
  .max(128, "Kata sandi terlalu panjang.");

const createSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(100),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      USERNAME_PATTERN,
      "Username 3–32 karakter: huruf kecil, angka, titik, atau garis bawah.",
    ),
  password,
  facilityId: z.union([z.uuid(), z.literal("")]),
  role: z.union([z.enum(FACILITY_ROLES), z.literal("")]),
  isAdmin: z.literal("on").optional(),
});

export async function createUserAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const input = parsed.data;

  if ((input.facilityId === "") !== (input.role === "")) {
    return fail("Pilih TPS 3R dan peran sekaligus, atau kosongkan keduanya.");
  }
  if (!input.isAdmin && input.role === "") {
    return fail("Pengguna non-admin perlu peran di salah satu TPS 3R.");
  }

  const [taken] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.username, input.username))
    .limit(1);
  if (taken) return fail(`Username "${input.username}" sudah dipakai.`);

  let created: { id: string };
  try {
    const result = await auth.api.createUser({
      headers: await headers(),
      body: {
        email: placeholderEmail(input.username),
        password: input.password,
        name: input.name,
        role: input.isAdmin ? "admin" : "user",
        data: { username: input.username, displayUsername: input.username },
      },
    });
    created = result.user;
  } catch {
    return fail("Gagal membuat akun. Coba lagi.");
  }

  if (input.facilityId && input.role) {
    await db.insert(membership).values({
      userId: created.id,
      facilityId: input.facilityId,
      role: input.role,
    });
  }

  return done(`Akun @${input.username} dibuat.`);
}

const membershipSchema = z.object({
  userId: z.string().min(1),
  facilityId: z.uuid(),
  role: z.union([z.enum(FACILITY_ROLES), z.literal("none")]),
});

export async function setMembershipAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const parsed = membershipSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Data peran tidak valid.");
  const { userId, facilityId, role } = parsed.data;

  const [target] = await db
    .select({ id: facility.id })
    .from(facility)
    .where(eq(facility.id, facilityId))
    .limit(1);
  if (!target) return fail("TPS 3R tidak ditemukan.");

  if (role === "none") {
    // Deactivate instead of delete, so history stays traceable.
    await db
      .update(membership)
      .set({ active: false })
      .where(
        and(
          eq(membership.userId, userId),
          eq(membership.facilityId, facilityId),
        ),
      );
    return done("Akses ke TPS 3R dicabut.");
  }

  await db
    .insert(membership)
    .values({ userId, facilityId, role })
    .onConflictDoUpdate({
      target: [membership.userId, membership.facilityId],
      set: { role, active: true },
    });
  return done("Peran disimpan.");
}

const userIdSchema = z.object({ userId: z.string().min(1) });

export async function setActiveAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = userIdSchema
    .extend({ active: z.enum(["true", "false"]) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Data tidak valid.");
  const { userId, active } = parsed.data;
  if (userId === admin.id)
    return fail("Anda tidak bisa menonaktifkan akun sendiri.");

  try {
    if (active === "true") {
      await auth.api.unbanUser({ headers: await headers(), body: { userId } });
      return done("Akun diaktifkan kembali.");
    }
    // Banning also revokes all of the user's sessions.
    await auth.api.banUser({
      headers: await headers(),
      body: { userId, banReason: "Dinonaktifkan oleh admin" },
    });
    return done("Akun dinonaktifkan dan semua sesinya dikeluarkan.");
  } catch {
    return fail("Gagal mengubah status akun.");
  }
}

export async function resetPasswordAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const parsed = userIdSchema
    .extend({ newPassword: password })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { userId, newPassword } = parsed.data;

  try {
    const h = await headers();
    await auth.api.setUserPassword({
      headers: h,
      body: { userId, newPassword },
    });
    await auth.api.revokeUserSessions({ headers: h, body: { userId } });
  } catch {
    return fail("Gagal mengatur ulang kata sandi.");
  }
  return done("Kata sandi diatur ulang. Pengguna harus masuk lagi.");
}

export async function setAdminAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = userIdSchema
    .extend({ isAdmin: z.enum(["true", "false"]) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Data tidak valid.");
  const { userId, isAdmin } = parsed.data;
  if (userId === admin.id)
    return fail("Anda tidak bisa mengubah peran admin sendiri.");

  try {
    await auth.api.setRole({
      headers: await headers(),
      body: { userId, role: isAdmin === "true" ? "admin" : "user" },
    });
  } catch {
    return fail("Gagal mengubah peran admin.");
  }
  return done(isAdmin === "true" ? "Dijadikan admin." : "Hak admin dicabut.");
}

/**
 * Delete an account for good (sessions, logins and memberships go with it).
 * Only for accounts that never recorded, validated or uploaded anything;
 * otherwise deactivate them so their name stays on their records.
 */
export async function deleteUserAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = userIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Data tidak valid.");
  const { userId } = parsed.data;
  if (userId === admin.id)
    return fail("Anda tidak bisa menghapus akun sendiri.");
  const result = await deleteAudited(db, {
    entityType: "user",
    entityId: userId,
    actorUserId: admin.id,
    facilityId: null,
    remove: async (tx) =>
      (
        await tx.delete(user).where(eq(user.id, userId)).returning({
          id: user.id,
          name: user.name,
          username: user.username,
          role: user.role,
        })
      )[0],
  });
  if (!result.ok) {
    return fail(
      result.reason === "in_use"
        ? "Tidak bisa dihapus: akun ini sudah punya catatan atau tindakan tercatat. Nonaktifkan saja."
        : "Akun tidak ditemukan.",
    );
  }
  return done("Akun dihapus.");
}

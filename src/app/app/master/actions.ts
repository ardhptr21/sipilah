"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseKg } from "@/lib/weight";
import { hasFacilityRole, requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { container, serviceArea, wasteCategory } from "@/server/db/schema";

// Master data (PRD FK12). Soft-deactivate only, never delete: offline devices and
// past records still reference these rows.

export type MasterActionState = { ok: boolean; message: string } | null;

const PATH = "/app/master";
const fail = (message: string): MasterActionState => ({ ok: false, message });
const done = (message: string): MasterActionState => {
  revalidatePath(PATH);
  return { ok: true, message };
};

/** Global master data (categories, containers): any PJ or an admin. */
async function requireMasterEditor() {
  const user = await requireUser(PATH);
  if (!user.isAdmin && !hasFacilityRole(user, ["penanggung_jawab"])) {
    return null;
  }
  return user;
}

const CATEGORY_COLORS = [
  "cat-organik",
  "cat-plastik",
  "cat-kertas",
  "cat-logam",
  "cat-kaca",
  "cat-residu",
  "cat-b3",
] as const;

const categorySchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,8}$/, "Kode 2–8 huruf/angka, mis. PLS."),
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(60),
  group: z.enum(["organik", "anorganik", "residu", "b3"]),
  colorToken: z.enum(CATEGORY_COLORS),
});

export async function addCategoryAction(
  _prev: MasterActionState,
  formData: FormData,
): Promise<MasterActionState> {
  if (!(await requireMasterEditor())) return fail("Akses ditolak.");
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const inserted = await db
    .insert(wasteCategory)
    .values(parsed.data)
    .onConflictDoNothing({ target: wasteCategory.code })
    .returning({ id: wasteCategory.id });
  if (inserted.length === 0) return fail(`Kode ${parsed.data.code} sudah ada.`);
  return done(`Kategori ${parsed.data.name} ditambahkan.`);
}

const containerSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(60),
  tareKg: z.string(),
});

export async function addContainerAction(
  _prev: MasterActionState,
  formData: FormData,
): Promise<MasterActionState> {
  if (!(await requireMasterEditor())) return fail("Akses ditolak.");
  const parsed = containerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const tareDag = parseKg(parsed.data.tareKg);
  if (tareDag === null) return fail("Tara harus angka kg, maks. 2 desimal.");
  await db.insert(container).values({ name: parsed.data.name, tareDag });
  return done(`Wadah ${parsed.data.name} ditambahkan.`);
}

const areaSchema = z.object({
  facilityId: z.uuid(),
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(60),
});

export async function addAreaAction(
  _prev: MasterActionState,
  formData: FormData,
): Promise<MasterActionState> {
  const user = await requireUser(PATH);
  const parsed = areaSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { facilityId, name } = parsed.data;
  if (
    !user.isAdmin &&
    !hasFacilityRole(user, ["penanggung_jawab"], facilityId)
  ) {
    return fail("Akses ditolak.");
  }
  const inserted = await db
    .insert(serviceArea)
    .values({ facilityId, name })
    .onConflictDoNothing()
    .returning({ id: serviceArea.id });
  if (inserted.length === 0) return fail(`Wilayah ${name} sudah ada.`);
  return done(`Wilayah ${name} ditambahkan.`);
}

const toggleSchema = z.object({
  kind: z.enum(["category", "container", "area"]),
  id: z.uuid(),
  active: z.enum(["true", "false"]),
});

export async function toggleActiveAction(
  _prev: MasterActionState,
  formData: FormData,
): Promise<MasterActionState> {
  const user = await requireUser(PATH);
  const parsed = toggleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Data tidak valid.");
  const { kind, id } = parsed.data;
  const active = parsed.data.active === "true";

  if (kind === "area") {
    const [area] = await db
      .select({ facilityId: serviceArea.facilityId })
      .from(serviceArea)
      .where(eq(serviceArea.id, id))
      .limit(1);
    if (
      !area ||
      (!user.isAdmin &&
        !hasFacilityRole(user, ["penanggung_jawab"], area.facilityId))
    ) {
      return fail("Akses ditolak.");
    }
    await db.update(serviceArea).set({ active }).where(eq(serviceArea.id, id));
  } else {
    if (!user.isAdmin && !hasFacilityRole(user, ["penanggung_jawab"])) {
      return fail("Akses ditolak.");
    }
    const table = kind === "category" ? wasteCategory : container;
    await db.update(table).set({ active }).where(eq(table.id, id));
  }
  return done(active ? "Diaktifkan." : "Dinonaktifkan.");
}

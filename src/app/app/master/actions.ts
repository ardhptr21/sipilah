"use server";

import { eq } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { PARTNER_TYPES } from "@/lib/partners";
import { closureSchema, scheduleSchema } from "@/lib/schedule";
import { parseKg } from "@/lib/weight";
import { writeAudit } from "@/server/audit";
import { hasFacilityRole, requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import {
  container,
  facilityClosure,
  partner,
  processType,
  productType,
  serviceArea,
  serviceSchedule,
  wasteCategory,
} from "@/server/db/schema";
import {
  type DeleteResult,
  deleteAudited,
  IN_USE_MESSAGE,
} from "@/server/deletion";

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

const nameSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(60),
});

/** Product types (kompos, cacahan PET, …): global, like categories. */
export async function addProductTypeAction(
  _prev: MasterActionState,
  formData: FormData,
): Promise<MasterActionState> {
  if (!(await requireMasterEditor())) return fail("Akses ditolak.");
  const parsed = nameSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const inserted = await db
    .insert(productType)
    .values(parsed.data)
    .onConflictDoNothing({ target: productType.name })
    .returning({ id: productType.id });
  if (inserted.length === 0) return fail(`${parsed.data.name} sudah ada.`);
  return done(`Produk ${parsed.data.name} ditambahkan.`);
}

/** Process types (pengomposan, pencacahan, …): global. */
export async function addProcessTypeAction(
  _prev: MasterActionState,
  formData: FormData,
): Promise<MasterActionState> {
  if (!(await requireMasterEditor())) return fail("Akses ditolak.");
  const parsed = nameSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const inserted = await db
    .insert(processType)
    .values(parsed.data)
    .onConflictDoNothing({ target: processType.name })
    .returning({ id: processType.id });
  if (inserted.length === 0) return fail(`${parsed.data.name} sudah ada.`);
  return done(`Proses ${parsed.data.name} ditambahkan.`);
}

const partnerSchema = z.object({
  facilityId: z.uuid(),
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80),
  type: z.enum(PARTNER_TYPES, { error: "Pilih jenis mitra." }),
  contact: z
    .string()
    .trim()
    .max(80, "Kontak maksimal 80 karakter.")
    .transform((v) => v || null),
});

/** Partners (TPA, pengangkut, pengepul, bank sampah): per facility. */
export async function addPartnerAction(
  _prev: MasterActionState,
  formData: FormData,
): Promise<MasterActionState> {
  const user = await requireUser(PATH);
  const parsed = partnerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { facilityId, name } = parsed.data;
  if (
    !user.isAdmin &&
    !hasFacilityRole(user, ["penanggung_jawab"], facilityId)
  ) {
    return fail("Akses ditolak.");
  }
  const inserted = await db
    .insert(partner)
    .values(parsed.data)
    .onConflictDoNothing()
    .returning({ id: partner.id });
  if (inserted.length === 0) return fail(`Mitra ${name} sudah ada.`);
  return done(`Mitra ${name} ditambahkan.`);
}

const MASTER_KINDS = [
  "category",
  "container",
  "area",
  "product",
  "process",
  "partner",
  "schedule",
  "closure",
] as const;
export type MasterKind = (typeof MASTER_KINDS)[number];

const toggleSchema = z.object({
  kind: z.enum(MASTER_KINDS),
  id: z.uuid(),
  active: z.enum(["true", "false"]),
});

/** Global tables: any PJ or an admin may toggle. */
const GLOBAL_TABLES = {
  category: wasteCategory,
  container,
  product: productType,
  process: processType,
};

/** Per-facility tables: only that facility's PJ (or an admin). */
const FACILITY_TABLES = {
  area: serviceArea,
  partner,
  schedule: serviceSchedule,
  closure: facilityClosure,
};

function auditToggle(
  actorUserId: string,
  kind: MasterKind,
  id: string,
  active: boolean,
  facilityId: string | null,
) {
  return writeAudit(db, {
    facilityId,
    entityType: `master_${kind}`,
    entityId: id,
    action: active ? "aktifkan" : "nonaktifkan",
    after: { active },
    actorUserId,
  });
}

export async function toggleActiveAction(
  _prev: MasterActionState,
  formData: FormData,
): Promise<MasterActionState> {
  const user = await requireUser(PATH);
  const parsed = toggleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Data tidak valid.");
  const { kind, id } = parsed.data;
  const active = parsed.data.active === "true";

  if (
    kind === "area" ||
    kind === "partner" ||
    kind === "schedule" ||
    kind === "closure"
  ) {
    const table = FACILITY_TABLES[kind];
    const [row] = await db
      .select({ facilityId: table.facilityId })
      .from(table)
      .where(eq(table.id, id))
      .limit(1);
    if (
      !row ||
      (!user.isAdmin &&
        !hasFacilityRole(user, ["penanggung_jawab"], row.facilityId))
    ) {
      return fail("Akses ditolak.");
    }
    await db.update(table).set({ active }).where(eq(table.id, id));
    await auditToggle(user.id, kind, id, active, row.facilityId);
  } else {
    if (!user.isAdmin && !hasFacilityRole(user, ["penanggung_jawab"])) {
      return fail("Akses ditolak.");
    }
    const table = GLOBAL_TABLES[kind];
    await db.update(table).set({ active }).where(eq(table.id, id));
    await auditToggle(user.id, kind, id, active, null);
  }
  if (kind === "schedule") updateTag("jadwal");
  if (kind === "closure") updateTag("hasil");
  return done(active ? "Diaktifkan." : "Dinonaktifkan.");
}

/** Service schedule slot for an area (PRD FK11 /jadwal): that facility's PJ. */
export async function addScheduleAction(
  _prev: MasterActionState,
  formData: FormData,
): Promise<MasterActionState> {
  const user = await requireUser(PATH);
  const parsed = scheduleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const [area] = await db
    .select({ facilityId: serviceArea.facilityId, name: serviceArea.name })
    .from(serviceArea)
    .where(eq(serviceArea.id, parsed.data.serviceAreaId))
    .limit(1);
  if (
    !area ||
    (!user.isAdmin &&
      !hasFacilityRole(user, ["penanggung_jawab"], area.facilityId))
  ) {
    return fail("Akses ditolak.");
  }
  const [row] = await db
    .insert(serviceSchedule)
    .values({ ...parsed.data, facilityId: area.facilityId })
    .returning({ id: serviceSchedule.id });
  await writeAudit(db, {
    facilityId: area.facilityId,
    entityType: "master_schedule",
    entityId: row.id,
    action: "buat",
    after: parsed.data,
    actorUserId: user.id,
  });
  updateTag("jadwal");
  return done(`Jadwal ${area.name} ditambahkan.`);
}

/**
 * Declare a closure day (PRD §7.2): that facility's PJ. Re-adding a date that
 * was deactivated switches it back on with the new reason.
 */
export async function addClosureAction(
  _prev: MasterActionState,
  formData: FormData,
): Promise<MasterActionState> {
  const user = await requireUser(PATH);
  const parsed = closureSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { facilityId } = parsed.data;
  if (
    !user.isAdmin &&
    !hasFacilityRole(user, ["penanggung_jawab"], facilityId)
  ) {
    return fail("Akses ditolak.");
  }
  const [row] = await db
    .insert(facilityClosure)
    .values(parsed.data)
    .onConflictDoUpdate({
      target: [facilityClosure.facilityId, facilityClosure.date],
      set: { reason: parsed.data.reason, active: true },
    })
    .returning({ id: facilityClosure.id });
  await writeAudit(db, {
    facilityId,
    entityType: "master_closure",
    entityId: row.id,
    action: "buat",
    after: parsed.data,
    actorUserId: user.id,
  });
  updateTag("hasil");
  return done(`Hari tutup ${parsed.data.date} dicatat.`);
}

const deleteSchema = z.object({ kind: z.enum(MASTER_KINDS), id: z.uuid() });

/**
 * Delete a master-data item for good (FK12). Refused while any record or other
 * data still uses it; then the PJ deactivates it instead.
 */
export async function deleteMasterAction(
  _prev: MasterActionState,
  formData: FormData,
): Promise<MasterActionState> {
  const user = await requireUser(PATH);
  const parsed = deleteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Data tidak valid.");
  const { kind, id } = parsed.data;

  let result: DeleteResult;
  if (
    kind === "area" ||
    kind === "partner" ||
    kind === "schedule" ||
    kind === "closure"
  ) {
    const table = FACILITY_TABLES[kind];
    const [row] = await db
      .select({ facilityId: table.facilityId })
      .from(table)
      .where(eq(table.id, id))
      .limit(1);
    if (
      !row ||
      (!user.isAdmin &&
        !hasFacilityRole(user, ["penanggung_jawab"], row.facilityId))
    ) {
      return fail("Akses ditolak.");
    }
    result = await deleteAudited(db, {
      entityType: `master_${kind}`,
      entityId: id,
      actorUserId: user.id,
      remove: async (tx) =>
        (await tx.delete(table).where(eq(table.id, id)).returning())[0],
    });
  } else {
    if (!user.isAdmin && !hasFacilityRole(user, ["penanggung_jawab"])) {
      return fail("Akses ditolak.");
    }
    const table = GLOBAL_TABLES[kind];
    result = await deleteAudited(db, {
      entityType: `master_${kind}`,
      entityId: id,
      actorUserId: user.id,
      facilityId: null,
      remove: async (tx) =>
        (await tx.delete(table).where(eq(table.id, id)).returning())[0],
    });
  }
  if (!result.ok) {
    return fail(
      result.reason === "in_use" ? IN_USE_MESSAGE : "Data tidak ditemukan.",
    );
  }
  if (kind === "schedule") updateTag("jadwal");
  if (kind === "closure") updateTag("hasil");
  return done("Dihapus.");
}

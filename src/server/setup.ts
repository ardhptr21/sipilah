import { and, eq, inArray, sql } from "drizzle-orm";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/sync/types";

// "Siapkan TPS 3R": what a new facility still needs before recording makes
// sense (FK12). Shown to the PJ on Ringkasan until every step is done.

export type SetupStep = {
  key: string;
  label: string;
  hint: string;
  /** Where to fix it; absent when only someone else (the admin) can. */
  href?: string;
  done: boolean;
};

const n = sql<number>`count(*)::int`;

export async function setupSteps(
  db: Db,
  facilityId: string,
  viewer: { isAdmin: boolean } = { isAdmin: false },
): Promise<SetupStep[]> {
  const active = <T extends { facilityId: unknown; active: unknown }>(t: T) =>
    and(
      eq(t.facilityId as typeof schema.serviceArea.facilityId, facilityId),
      eq(t.active as typeof schema.serviceArea.active, true),
    );
  const [
    [areas],
    [categories],
    [destinations],
    [buyers],
    [schedules],
    [staff],
    [counts],
  ] = await Promise.all([
    db.select({ n }).from(schema.serviceArea).where(active(schema.serviceArea)),
    db
      .select({ n })
      .from(schema.wasteCategory)
      .where(eq(schema.wasteCategory.active, true)),
    db
      .select({ n })
      .from(schema.partner)
      .where(
        and(
          active(schema.partner),
          inArray(schema.partner.type, ["tpa", "pengangkut"]),
        ),
      ),
    db
      .select({ n })
      .from(schema.partner)
      .where(
        and(
          active(schema.partner),
          inArray(schema.partner.type, ["pengepul", "bank_sampah"]),
        ),
      ),
    db
      .select({ n })
      .from(schema.serviceSchedule)
      .where(active(schema.serviceSchedule)),
    db
      .select({ n })
      .from(schema.membership)
      .where(
        and(
          eq(schema.membership.facilityId, facilityId),
          eq(schema.membership.active, true),
          eq(schema.membership.role, "petugas"),
        ),
      ),
    db
      .select({ n })
      .from(schema.stockCount)
      .where(
        and(
          eq(schema.stockCount.facilityId, facilityId),
          eq(schema.stockCount.validationStatus, "tervalidasi"),
        ),
      ),
  ]);

  return [
    {
      key: "wilayah",
      label: "Wilayah layanan",
      hint: "RT/RW asal sampah",
      href: "/app/master?tab=wilayah",
      done: areas.n > 0,
    },
    {
      key: "kategori",
      label: "Kategori sampah",
      hint: "minimal organik, anorganik, residu",
      href: "/app/master?tab=kategori",
      done: categories.n >= 3,
    },
    {
      key: "tujuan-residu",
      label: "Tujuan residu",
      hint: "TPA atau pengangkut",
      href: "/app/master?tab=mitra",
      done: destinations.n > 0,
    },
    {
      key: "pembeli",
      label: "Penerima produk",
      hint: "pengepul atau bank sampah",
      href: "/app/master?tab=mitra",
      done: buyers.n > 0,
    },
    {
      key: "jadwal",
      label: "Jadwal layanan",
      hint: "tampil di halaman /jadwal untuk warga",
      href: "/app/master?tab=jadwal",
      done: schedules.n > 0,
    },
    {
      key: "petugas",
      label: "Akun petugas",
      hint: viewer.isAdmin
        ? "buat akun dengan peran petugas"
        : "minta admin membuatkan akunnya",
      href: viewer.isAdmin ? "/app/admin/pengguna" : undefined,
      done: staff.n > 0,
    },
    {
      key: "opname",
      label: "Stok opname pertama",
      hint: "titik awal neraca massa, lalu validasi",
      href: "/app/catat/stok-opname",
      done: counts.n > 0,
    },
  ];
}

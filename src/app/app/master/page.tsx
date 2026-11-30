import { asc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import {
  AddAreaForm,
  AddCategoryForm,
  AddContainerForm,
  MasterItem,
} from "@/components/master/master-forms";
import { MasterTabs } from "@/components/master/master-tabs";
import { MasterPageSkeleton } from "@/components/skeletons";
import { formatKg } from "@/lib/weight";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import {
  container,
  facility,
  serviceArea,
  wasteCategory,
} from "@/server/db/schema";

export const metadata: Metadata = { title: "Data master" };

export default function MasterPage() {
  return (
    <>
      <PageTitle
        title="Data master"
        description="Kategori sampah, wadah (tara), dan wilayah layanan yang dipakai formulir pencatatan. Data tidak dihapus, hanya dinonaktifkan."
      />
      <Suspense fallback={<MasterPageSkeleton />}>
        <Master />
      </Suspense>
    </>
  );
}

const GROUP_LABEL: Record<string, string> = {
  organik: "Organik",
  anorganik: "Anorganik",
  residu: "Residu",
  b3: "B3",
};

async function Master() {
  const user = await requireUser("/app/master");
  const pjFacilityIds = user.memberships
    .filter((m) => m.role === "penanggung_jawab")
    .map((m) => m.facilityId);
  if (!user.isAdmin && pjFacilityIds.length === 0) forbidden();

  const facilityFilter = user.isAdmin
    ? undefined
    : inArray(facility.id, pjFacilityIds);

  const [categories, containers, facilities, areas] = await Promise.all([
    db
      .select()
      .from(wasteCategory)
      .orderBy(asc(wasteCategory.sort), asc(wasteCategory.name)),
    db.select().from(container).orderBy(asc(container.name)),
    db
      .select({ id: facility.id, name: facility.name, code: facility.code })
      .from(facility)
      .where(facilityFilter)
      .orderBy(asc(facility.name)),
    db
      .select({
        id: serviceArea.id,
        name: serviceArea.name,
        active: serviceArea.active,
        facilityId: serviceArea.facilityId,
        facilityName: facility.name,
      })
      .from(serviceArea)
      .innerJoin(facility, eq(serviceArea.facilityId, facility.id))
      .where(facilityFilter)
      .orderBy(
        asc(facility.name),
        asc(serviceArea.sort),
        asc(serviceArea.name),
      ),
  ]);

  // Active items first, then deactivated ones (kept for history, PRD FK12).
  const byActive = <T extends { active: boolean }>(rows: T[]) =>
    [...rows].sort((a, b) => Number(b.active) - Number(a.active));
  const activeCount = (rows: { active: boolean }[]) =>
    rows.filter((r) => r.active).length;

  return (
    <MasterTabs
      panels={[
        {
          key: "kategori",
          label: "Kategori",
          total: categories.length,
          active: activeCount(categories),
          description:
            "Jenis sampah di formulir Terima. Warna dipakai untuk ubin kategori.",
          form: <AddCategoryForm />,
          list: byActive(categories).map((c) => (
            <MasterItem
              key={c.id}
              kind="category"
              id={c.id}
              active={c.active}
              swatch={`bg-${c.colorToken}`}
              title={c.name}
              meta={`${c.code} · ${GROUP_LABEL[c.group]}`}
            />
          )),
        },
        {
          key: "wadah",
          label: "Wadah",
          total: containers.length,
          active: activeCount(containers),
          description:
            "Tara (berat wadah kosong) terisi otomatis saat petugas memilih wadah.",
          form: <AddContainerForm />,
          list: byActive(containers).map((c) => (
            <MasterItem
              key={c.id}
              kind="container"
              id={c.id}
              active={c.active}
              title={c.name}
              meta={`Tara ${formatKg(c.tareDag)} kg`}
            />
          )),
        },
        {
          key: "wilayah",
          label: "Wilayah",
          total: areas.length,
          active: activeCount(areas),
          description:
            "Asal sampah per RT/RW atau kelurahan. Tanpa data rumah tangga.",
          form: <AddAreaForm facilities={facilities} />,
          list: byActive(areas).map((a) => (
            <MasterItem
              key={a.id}
              kind="area"
              id={a.id}
              active={a.active}
              title={a.name}
              meta={a.facilityName}
            />
          )),
        },
      ]}
    />
  );
}

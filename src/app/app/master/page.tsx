import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import {
  AddAreaForm,
  AddCategoryForm,
  AddClosureForm,
  AddContainerForm,
  AddNamedForm,
  AddPartnerForm,
  AddScheduleForm,
  MasterItem,
} from "@/components/master/master-forms";
import { MasterTabs } from "@/components/master/master-tabs";
import { FacilitySwitcher } from "@/components/reports/facility-switcher";
import { MasterPageSkeleton } from "@/components/skeletons";
import { PARTNER_TYPE_LABEL, type PartnerType } from "@/lib/partners";
import { WEEKDAY_LABEL } from "@/lib/schedule";
import { formatKg } from "@/lib/weight";

/** "2026-12-25" → "Jumat, 25 Desember 2026" (a WIB calendar date, no time). */
const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));

import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import {
  container,
  facility,
  facilityClosure,
  partner,
  processType,
  productType,
  serviceArea,
  serviceSchedule,
  wasteCategory,
} from "@/server/db/schema";

export const metadata: Metadata = { title: "Data master" };

export default function MasterPage({ searchParams }: PageProps<"/app/master">) {
  return (
    <>
      <PageTitle
        title="Data master"
        description="Daftar pilihan yang dipakai formulir pencatatan: kategori, wadah, wilayah, produk, proses, mitra, jadwal layanan, dan hari tutup. Data yang belum dipakai bisa dihapus; yang sudah dipakai catatan cukup dinonaktifkan agar riwayat tetap utuh."
      />
      <Suspense fallback={<MasterPageSkeleton />}>
        <Master searchParams={searchParams} />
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

async function Master({
  searchParams,
}: {
  searchParams: PageProps<"/app/master">["searchParams"];
}) {
  const user = await requireUser("/app/master");
  const params = await searchParams;
  const pjFacilityIds = user.memberships
    .filter((m) => m.role === "penanggung_jawab")
    .map((m) => m.facilityId);
  if (!user.isAdmin && pjFacilityIds.length === 0) forbidden();

  const facilityFilter = user.isAdmin
    ? undefined
    : inArray(facility.id, pjFacilityIds);

  // Per-facility lists follow the TPS 3R chosen in the first row (?tps=).
  const facilities = await db
    .select({ id: facility.id, name: facility.name, code: facility.code })
    .from(facility)
    .where(and(facilityFilter, eq(facility.active, true)))
    .orderBy(asc(facility.name));
  const selected = facilities.find((f) => f.id === params.tps) ?? facilities[0];
  // No active facility yet: per-facility lists are simply empty.
  const selectedId = selected?.id ?? "00000000-0000-0000-0000-000000000000";

  const [
    categories,
    containers,
    areas,
    products,
    processes,
    partners,
    schedules,
    closures,
  ] = await Promise.all([
    db
      .select()
      .from(wasteCategory)
      .orderBy(asc(wasteCategory.sort), asc(wasteCategory.name)),
    db.select().from(container).orderBy(asc(container.name)),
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
      .where(eq(serviceArea.facilityId, selectedId))
      .orderBy(
        asc(facility.name),
        asc(serviceArea.sort),
        asc(serviceArea.name),
      ),
    db
      .select()
      .from(productType)
      .orderBy(asc(productType.sort), asc(productType.name)),
    db
      .select()
      .from(processType)
      .orderBy(asc(processType.sort), asc(processType.name)),
    db
      .select({
        id: partner.id,
        name: partner.name,
        type: partner.type,
        contact: partner.contact,
        active: partner.active,
        facilityName: facility.name,
      })
      .from(partner)
      .innerJoin(facility, eq(partner.facilityId, facility.id))
      .where(eq(partner.facilityId, selectedId))
      .orderBy(asc(facility.name), asc(partner.sort), asc(partner.name)),
    db
      .select({
        id: serviceSchedule.id,
        weekday: serviceSchedule.weekday,
        startTime: serviceSchedule.startTime,
        endTime: serviceSchedule.endTime,
        note: serviceSchedule.note,
        active: serviceSchedule.active,
        areaName: serviceArea.name,
      })
      .from(serviceSchedule)
      .innerJoin(serviceArea, eq(serviceSchedule.serviceAreaId, serviceArea.id))
      .innerJoin(facility, eq(serviceSchedule.facilityId, facility.id))
      .where(eq(serviceSchedule.facilityId, selectedId))
      .orderBy(
        asc(serviceArea.sort),
        asc(serviceArea.name),
        asc(serviceSchedule.weekday),
        asc(serviceSchedule.startTime),
      ),
    db
      .select({
        id: facilityClosure.id,
        date: facilityClosure.date,
        reason: facilityClosure.reason,
        active: facilityClosure.active,
        facilityName: facility.name,
      })
      .from(facilityClosure)
      .innerJoin(facility, eq(facilityClosure.facilityId, facility.id))
      .where(eq(facilityClosure.facilityId, selectedId))
      .orderBy(desc(facilityClosure.date))
      .limit(120),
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
          header: <SharedNote />,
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
          header: <SharedNote />,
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
          header: (
            <FacilityRow facilities={facilities} selectedId={selected?.id} />
          ),
          label: "Wilayah",
          total: areas.length,
          active: activeCount(areas),
          description:
            "Asal sampah per RT/RW atau kelurahan. Tanpa data rumah tangga.",
          form: <AddAreaForm facilities={selected ? [selected] : []} />,
          list: byActive(areas).map((a) => (
            <MasterItem
              key={a.id}
              kind="area"
              id={a.id}
              active={a.active}
              title={a.name}
            />
          )),
        },
        {
          key: "produk",
          header: <SharedNote />,
          label: "Produk",
          total: products.length,
          active: activeCount(products),
          description:
            "Hasil olahan yang disalurkan keluar, mis. kompos atau cacahan PET.",
          form: <AddNamedForm kind="product" placeholder="Kompos" />,
          list: byActive(products).map((p) => (
            <MasterItem
              key={p.id}
              kind="product"
              id={p.id}
              active={p.active}
              title={p.name}
            />
          )),
        },
        {
          key: "proses",
          header: <SharedNote />,
          label: "Proses",
          total: processes.length,
          active: activeCount(processes),
          description:
            "Jenis pengolahan untuk batch, mis. pengomposan atau pencacahan.",
          form: <AddNamedForm kind="process" placeholder="Pengomposan" />,
          list: byActive(processes).map((p) => (
            <MasterItem
              key={p.id}
              kind="process"
              id={p.id}
              active={p.active}
              title={p.name}
            />
          )),
        },
        {
          key: "mitra",
          header: (
            <FacilityRow facilities={facilities} selectedId={selected?.id} />
          ),
          label: "Mitra",
          total: partners.length,
          active: activeCount(partners),
          description:
            "Penerima produk (pengepul, bank sampah) dan tujuan residu (TPA, pengangkut).",
          form: <AddPartnerForm facilities={selected ? [selected] : []} />,
          list: byActive(partners).map((p) => (
            <MasterItem
              key={p.id}
              kind="partner"
              id={p.id}
              active={p.active}
              title={p.name}
              meta={[PARTNER_TYPE_LABEL[p.type as PartnerType], p.contact]
                .filter(Boolean)
                .join(" · ")}
            />
          )),
        },
        {
          key: "jadwal",
          header: (
            <FacilityRow facilities={facilities} selectedId={selected?.id} />
          ),
          label: "Jadwal",
          total: schedules.length,
          active: activeCount(schedules),
          description:
            "Hari dan jam layanan per wilayah. Tampil di halaman publik /jadwal.",
          form: (
            <AddScheduleForm
              areas={areas
                .filter((a) => a.active)
                .map((a) => ({
                  id: a.id,
                  name: a.name,
                  facilityName: a.facilityName,
                }))}
            />
          ),
          list: byActive(schedules).map((sch) => (
            <MasterItem
              key={sch.id}
              kind="schedule"
              id={sch.id}
              active={sch.active}
              title={`${sch.areaName} · ${WEEKDAY_LABEL[sch.weekday]}`}
              meta={`${sch.startTime}–${sch.endTime}${sch.note ? ` · ${sch.note}` : ""}`}
            />
          )),
        },
        {
          key: "libur",
          header: (
            <FacilityRow facilities={facilities} selectedId={selected?.id} />
          ),
          label: "Hari tutup",
          total: closures.length,
          active: activeCount(closures),
          description:
            "Hari TPS 3R tidak beroperasi. Mengurangi hari operasional di Ringkasan.",
          form: <AddClosureForm facilities={selected ? [selected] : []} />,
          list: byActive(closures).map((c) => (
            <MasterItem
              key={c.id}
              kind="closure"
              id={c.id}
              active={c.active}
              title={formatDate(c.date)}
              meta={[c.reason].filter(Boolean).join(" · ")}
            />
          )),
        },
      ]}
    />
  );
}

/** First row of a per-TPS tab: which TPS 3R this list and its form are for. */
function FacilityRow({
  facilities,
  selectedId,
}: {
  facilities: { id: string; name: string }[];
  selectedId?: string;
}) {
  if (!selectedId) {
    return (
      <p className="rounded-md border-2 border-dashed border-ink p-4">
        Belum ada TPS 3R aktif. Admin menambahkannya di Kelola TPS 3R.
      </p>
    );
  }
  if (facilities.length === 1) {
    return (
      <p className="w-fit rounded-md border-2 border-ink bg-card px-3 py-1.5 text-sm">
        TPS 3R: <strong>{facilities[0].name}</strong>
      </p>
    );
  }
  return (
    <FacilitySwitcher
      key={selectedId}
      path="/app/master"
      facilities={facilities}
      facilityId={selectedId}
      params={{}}
    />
  );
}

/** First row of a shared tab: the same list is used by every TPS 3R. */
function SharedNote() {
  return (
    <p className="w-fit rounded-md border-2 border-ink bg-muted px-3 py-1.5 text-sm">
      Berlaku untuk semua TPS 3R
    </p>
  );
}

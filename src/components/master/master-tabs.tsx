"use client";

import {
  Box,
  CalendarDays,
  CalendarOff,
  Cog,
  Handshake,
  MapPin,
  Package,
  Tags,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const ICONS = {
  kategori: Tags,
  wadah: Box,
  wilayah: MapPin,
  produk: Package,
  proses: Cog,
  mitra: Handshake,
  jadwal: CalendarDays,
  libur: CalendarOff,
} as const;

export type MasterTabKey = keyof typeof ICONS;

export type MasterPanel = {
  key: MasterTabKey;
  label: string;
  total: number;
  active: number;
  description: string;
  form: React.ReactNode;
  list: React.ReactNode;
  /** First row of the tab: the TPS 3R picker, or a "shared" note. */
  header?: React.ReactNode;
};

/**
 * Data master as a vertical tab rail: one dataset at a time. The rail stays in
 * view (sticky) while the list scrolls, and never needs a horizontal scrollbar
 * however many datasets there are. The open tab lives in `?tab=` so it survives
 * reloads and can be linked. Below `sm` a native select switches instead.
 */
export function MasterTabs({ panels }: { panels: MasterPanel[] }) {
  const searchParams = useSearchParams();
  const requested = searchParams.get("tab");
  const [tab, setTab] = useState<string>(
    panels.some((p) => p.key === requested)
      ? (requested as string)
      : panels[0].key,
  );

  function change(value: string) {
    setTab(value);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", value);
    // Native history API: updates the URL without a server round trip.
    window.history.replaceState(null, "", url);
  }

  return (
    <Tabs
      value={tab}
      onValueChange={change}
      orientation="vertical"
      className="flex-col sm:flex-row sm:items-start"
    >
      <div className="flex flex-col gap-1 sm:hidden">
        <label htmlFor="master-tab" className="text-xs font-bold">
          Jenis data
        </label>
        <NativeSelect
          id="master-tab"
          value={tab}
          onChange={(e) => change(e.target.value)}
          selectClassName="border-3 bg-secondary font-heading font-bold shadow-brutal-sm hover:bg-secondary"
        >
          {panels.map((p) => (
            <NativeSelectOption key={p.key} value={p.key}>
              {p.label} ({p.active} aktif)
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {/* Sticky below the fixed mobile header (h-14); at lg there is no top bar. */}
      <TabsList
        aria-label="Jenis data master"
        className="hidden w-48 shrink-0 self-start sm:sticky sm:top-20 sm:flex lg:top-6 xl:w-56"
      >
        {panels.map((p) => {
          const Icon = ICONS[p.key];
          return (
            <TabsTrigger key={p.key} value={p.key}>
              <Icon aria-hidden />
              <span className="flex-1 text-left">{p.label}</span>
              <span className="rounded-sm border-2 border-ink bg-white px-1.5 font-mono text-xs">
                {p.active}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>

      {panels.map((p) => (
        <TabsContent key={p.key} value={p.key} className="min-w-0">
          <div className="flex flex-col gap-6">
            {p.header}
            {/* List first, add form below it: looking things up is more common than adding. */}
            <section className="order-2 rounded-md border-3 border-ink bg-card p-5 shadow-brutal">
              <h2 className="text-xl">Tambah {p.label.toLowerCase()}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {p.description}
              </p>
              {p.form}
            </section>
            <section className="order-1 rounded-md border-3 border-ink bg-card p-5 shadow-brutal">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xl">Daftar {p.label.toLowerCase()}</h2>
                <p className="font-mono text-sm text-muted-foreground">
                  {p.active} aktif
                  {p.total > p.active && ` · ${p.total - p.active} nonaktif`}
                </p>
              </div>
              {p.total === 0 ? (
                <p className="mt-4 rounded-md border-2 border-dashed border-ink/40 p-6 text-center text-muted-foreground">
                  Belum ada data. Tambahkan lewat formulir tambah.
                </p>
              ) : (
                <ul className="mt-4 grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
                  {p.list}
                </ul>
              )}
            </section>
          </div>
        </TabsContent>
      ))}
    </Tabs>
  );
}

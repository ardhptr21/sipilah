"use client";

import { Building2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

/**
 * TPS 3R picker for report pages. A plain GET form, so it works without JS;
 * with JS it navigates as soon as a facility is chosen.
 */
export function FacilitySwitcher({
  path,
  facilities,
  facilityId,
  params,
}: {
  path: string;
  facilities: { id: string; name: string }[];
  facilityId: string;
  /** Other query params to keep (period kind and date). */
  params: Record<string, string>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <form method="get" action={path} className="flex flex-col gap-1">
      <label
        htmlFor="facility-switcher"
        className="inline-flex items-center gap-1 text-xs font-bold"
      >
        <Building2 aria-hidden className="size-3.5" /> TPS 3R
      </label>
      {Object.entries(params).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <div className="flex items-center gap-2">
        <NativeSelect
          id="facility-switcher"
          name="tps"
          defaultValue={facilityId}
          disabled={pending}
          onChange={(e) => {
            // Keep everything else in the URL (period, open tab, …).
            const q = new URLSearchParams(window.location.search);
            for (const [k, v] of Object.entries(params)) q.set(k, v);
            q.set("tps", e.target.value);
            startTransition(() => router.push(`${path}?${q}`));
          }}
          size="sm"
          className="min-w-56 sm:w-72"
          selectClassName="font-heading font-bold shadow-brutal-sm"
        >
          {facilities.map((f) => (
            <NativeSelectOption key={f.id} value={f.id}>
              {f.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <noscript>
          <button
            type="submit"
            className="h-11 rounded-md border-2 border-ink bg-secondary px-3 text-sm font-bold"
          >
            Tampilkan
          </button>
        </noscript>
      </div>
    </form>
  );
}

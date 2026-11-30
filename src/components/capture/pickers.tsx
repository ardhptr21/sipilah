"use client";

import { cn } from "cn";
import {
  Check,
  FlaskConical,
  GlassWater,
  Leaf,
  Newspaper,
  Recycle,
  Trash2,
  TriangleAlert,
  Wrench,
} from "lucide-react";
import {
  MEASURE_METHODS,
  METHOD_LABEL,
  type MeasureMethod,
} from "@/lib/intake";

const ICONS: Record<string, typeof Leaf> = {
  "cat-organik": Leaf,
  "cat-plastik": Recycle,
  "cat-kertas": Newspaper,
  "cat-logam": Wrench,
  "cat-kaca": GlassWater,
  "cat-residu": Trash2,
  "cat-b3": TriangleAlert,
};

export type CategoryOption = { id: string; name: string; colorToken: string };

/**
 * Big colour tiles with icon + label (PRD §15.7). Native radio inputs (visually
 * hidden) give arrow-key navigation and screen-reader semantics for free; the
 * selected tile is "pressed in".
 */
export function CategoryPicker({
  categories,
  value,
  onChange,
  error,
}: {
  categories: CategoryOption[];
  value: string | null;
  onChange: (id: string) => void;
  error?: string | null;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-base font-medium">Kategori sampah</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {categories.map((c) => {
          const Icon = ICONS[c.colorToken] ?? FlaskConical;
          const selected = value === c.id;
          return (
            <label
              key={c.id}
              data-testid="category-option"
              className={cn(
                `bg-${c.colorToken}`,
                "relative flex min-h-16 cursor-pointer items-center gap-3 rounded-md border-2 border-ink p-3 font-heading font-bold transition-transform duration-100 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring motion-reduce:transition-none",
                selected
                  ? "translate-x-[3px] translate-y-[3px] shadow-none ring-3 ring-ink ring-offset-2"
                  : "shadow-brutal hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-brutal-sm",
              )}
            >
              <input
                type="radio"
                name="category"
                value={c.id}
                checked={selected}
                onChange={() => onChange(c.id)}
                className="sr-only"
              />
              <Icon aria-hidden className="size-6 shrink-0" />
              <span className="leading-tight">{c.name}</span>
              {selected && (
                <Check
                  aria-hidden
                  className="absolute top-1.5 right-1.5 size-4"
                />
              )}
            </label>
          );
        })}
      </div>
      {error && (
        <p className="text-sm font-medium text-destructive-text">{error}</p>
      )}
    </fieldset>
  );
}

/** Segmented "Ditimbang | Perkiraan" (PRD §15.7), native radios. */
export function MethodToggle({
  value,
  onChange,
}: {
  value: MeasureMethod;
  onChange: (value: MeasureMethod) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-base font-medium">Cara mengukur</legend>
      <div className="grid grid-cols-2 overflow-hidden rounded-md border-2 border-ink">
        {MEASURE_METHODS.map((m, i) => (
          <label
            key={m}
            className={cn(
              "grid h-12 cursor-pointer place-items-center font-heading font-bold has-[:focus-visible]:outline-3 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-ring",
              i > 0 && "border-l-2 border-ink",
              value === m ? "bg-secondary" : "bg-white hover:bg-muted",
            )}
          >
            <input
              type="radio"
              name="method"
              value={m}
              checked={value === m}
              onChange={() => onChange(m)}
              className="sr-only"
            />
            {METHOD_LABEL[m]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

"use client";

import { cn } from "cn";
import { Label } from "@/components/ui/label";

/**
 * Kilogram input for petugas (PRD §15.7): decimal keypad, accepts `,` or `.`,
 * max 2 decimals, big mono digits, attached "kg" block. Value stays a string;
 * parse with `parseKg()` so weights never pass through floats.
 */
export function WeightInput({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  autoFocus,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  hint?: string;
  autoFocus?: boolean;
}) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-base">
        {label}
      </Label>
      <div
        className={cn(
          "flex h-16 overflow-hidden rounded-md border-2 border-ink bg-white focus-within:shadow-brutal-sm",
          error && "bg-destructive/15",
        )}
      >
        <input
          id={id}
          name={id}
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="next"
          // biome-ignore lint/a11y/noAutofocus: the next load is weighed right after saving
          autoFocus={autoFocus}
          value={value}
          onChange={(e) =>
            // Keep only digits and one decimal separator while typing.
            onChange(e.target.value.replace(/[^\d.,]/g, "").slice(0, 10))
          }
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          placeholder="0,00"
          className="min-w-0 flex-1 bg-transparent px-4 font-mono text-3xl font-bold outline-none placeholder:text-ink/25"
        />
        <span className="grid w-16 place-items-center border-l-2 border-ink bg-muted font-heading text-lg font-bold">
          kg
        </span>
      </div>
      {error ? (
        <p
          id={`${id}-error`}
          className="text-sm font-medium text-destructive-text"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

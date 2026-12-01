import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";
import type * as React from "react";

// shadcn NativeSelect, restyled for Neo Brutalism (PRD §15.6). A real <select>
// (system picker on phones, works offline, in forms and without JS) with the
// browser arrow replaced by our own chevron, so there is always room around it.
// `className` styles the wrapper (width, layout); `selectClassName` the control.

type NativeSelectProps = Omit<React.ComponentProps<"select">, "size"> & {
  /** default: 48 px (forms); sm: 44 px (filters, toolbars). */
  size?: "sm" | "default";
  selectClassName?: string;
};

function NativeSelect({
  className,
  selectClassName,
  size = "default",
  ...props
}: NativeSelectProps) {
  return (
    <div
      className={cn(
        "group/native-select relative w-full has-[select:disabled]:opacity-60",
        className,
      )}
      data-slot="native-select-wrapper"
      data-size={size}
    >
      <select
        data-slot="native-select"
        data-size={size}
        className={cn(
          "h-12 w-full min-w-0 cursor-pointer appearance-none rounded-md border-2 border-ink bg-white py-2 pr-11 pl-3 text-base text-ink transition-shadow outline-none hover:bg-muted/40 focus-visible:shadow-brutal-sm disabled:pointer-events-none disabled:cursor-not-allowed aria-invalid:border-destructive aria-invalid:bg-destructive/10",
          "data-[size=sm]:h-11 data-[size=sm]:text-sm",
          selectClassName,
        )}
        {...props}
      />
      <ChevronDownIcon
        aria-hidden="true"
        data-slot="native-select-icon"
        className="pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2 text-ink select-none"
      />
    </div>
  );
}

function NativeSelectOption({
  className,
  ...props
}: React.ComponentProps<"option">) {
  return (
    <option
      data-slot="native-select-option"
      className={cn("bg-[Canvas] text-[CanvasText]", className)}
      {...props}
    />
  );
}

function NativeSelectOptGroup({
  className,
  ...props
}: React.ComponentProps<"optgroup">) {
  return (
    <optgroup
      data-slot="native-select-optgroup"
      className={cn("bg-[Canvas] text-[CanvasText]", className)}
      {...props}
    />
  );
}

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption };

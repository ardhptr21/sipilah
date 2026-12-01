"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Tabs as TabsPrimitive } from "radix-ui";
import type * as React from "react";

// Neo Brutalism tabs (PRD §15.6). Horizontal: tabs sit on a 3 px ink baseline;
// the active tab is a filled block with a hard shadow. Vertical: a stacked rail
// of full-width blocks; the active one is filled and pushed out with a shadow.

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn(
        "group/tabs flex gap-6 data-horizontal:flex-col",
        className,
      )}
      {...props}
    />
  );
}

const tabsListVariants = cva(
  "group/tabs-list flex items-end gap-2 group-data-vertical/tabs:flex-col group-data-vertical/tabs:items-stretch",
  {
    variants: {
      variant: {
        // Tabs on a thick baseline; scrolls sideways on narrow screens.
        default:
          "-mx-1 overflow-x-auto border-b-3 border-ink px-1 pt-1 [scrollbar-width:none] group-data-vertical/tabs:mx-0 group-data-vertical/tabs:overflow-visible group-data-vertical/tabs:border-b-0 group-data-vertical/tabs:p-0",
        line: "gap-1",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

function TabsList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> &
  VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  );
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "relative -mb-[3px] inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-t-md border-3 border-ink bg-white px-4 font-heading text-sm font-bold whitespace-nowrap transition-colors outline-none hover:bg-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
        // Active: filled, raised, and its bottom border merges into the page.
        "data-active:border-b-paper data-active:bg-secondary data-active:shadow-[4px_-1px_0_0_var(--ink)]",
        // Vertical rail: full-width blocks, left-aligned, no baseline merge.
        "group-data-vertical/tabs:mb-0 group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start group-data-vertical/tabs:rounded-md group-data-vertical/tabs:px-3 group-data-vertical/tabs:data-active:-translate-x-0.5 group-data-vertical/tabs:data-active:-translate-y-0.5 group-data-vertical/tabs:data-active:border-b-ink group-data-vertical/tabs:data-active:shadow-brutal-sm",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger, tabsListVariants };
